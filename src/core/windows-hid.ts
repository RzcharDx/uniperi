/**
 * Windows HID transport via Bun FFI (setupapi.dll + hid.dll + kernel32).
 *
 * No native addon, no extra dependency: the compiled UniPeri.exe calls
 * the same Win32 APIs vendor config apps use:
 *   SetupDiGetClassDevsW / SetupDiEnumDeviceInterfaces /
 *   SetupDiGetDeviceInterfaceDetailW  -> HID device paths
 *   CreateFileW + HidD_GetAttributes  -> VID/PID/version
 *   HidD_GetProductString / ManufacturerString, HidP_GetCaps
 *   HidD_SetFeature/GetFeature, WriteFile/ReadFile (overlapped, timeout)
 *
 * Struct layouts are x64 (the shipped exe is bun-windows-x64); offsets
 * are exported as constants and unit-tested. Every FFI call is wrapped:
 * failures land in diagnostics, never crash the server. On non-Windows
 * or FFI load failure the caller falls back to demo mode.
 *
 * NOTE: developed without Windows hardware available; first real run
 * is on the user's PC. Diagnostics export exists for that reason.
 */
import { createHash } from "node:crypto";
import type { HidDeviceRef, HidTransport } from "./transport";

export interface WinHidInterface {
  path: string;
  vid: number;
  pid: number;
  version: number | null;
  product: string;
  manufacturer: string;
  usagePage: number | null;
  usage: number | null;
  inputReportLength: number | null;
  outputReportLength: number | null;
  featureReportLength: number | null;
  openError: number | null; // Win32 error when CreateFile failed
}

export interface WinHidDiagnostics {
  platform: string;
  ok: boolean;
  error: string | null;
  interfaces: (Omit<WinHidInterface, "path"> & { pathHash: string; path: string })[];
  errors: { stage: string; code: number | null; message: string }[];
  enumeratedAt: string;
}

/** x64 struct sizes/offsets (unit-tested constants). */
export const WIN_STRUCT = {
  GUID_SIZE: 16,
  SP_DEVICE_INTERFACE_DATA_SIZE: 32, // cbSize4 + GUID16 + Flags4 + pad4 + Reserved8
  SP_DEVICE_INTERFACE_DATA_FLAGS_OFFSET: 20,
  SP_DETAIL_CBSIZE_X64: 8, // sizeof(SP_DEVICE_INTERFACE_DETAIL_DATA_W)
  SP_DETAIL_PATH_OFFSET: 4,
  HIDD_ATTRIBUTES_SIZE: 12, // Size4 + VID2 + PID2 + Version2 + pad2
  HIDD_ATTRIBUTES_VID_OFFSET: 4,
  HIDD_ATTRIBUTES_PID_OFFSET: 6,
  HIDD_ATTRIBUTES_VERSION_OFFSET: 8,
  HIDP_CAPS_SIZE: 64,
  HIDP_CAPS_USAGE_OFFSET: 0,
  HIDP_CAPS_USAGE_PAGE_OFFSET: 2,
  HIDP_CAPS_INPUT_LEN_OFFSET: 4,
  HIDP_CAPS_OUTPUT_LEN_OFFSET: 6,
  HIDP_CAPS_FEATURE_LEN_OFFSET: 8,
  OVERLAPPED_SIZE: 32,
  OVERLAPPED_EVENT_OFFSET: 24,
} as const;

/** GUID_DEVINTERFACE_HID {4D1E55B2-F16F-11CF-88CB-001111000030} */
export function hidInterfaceGuidBytes(): Uint8Array {
  const b = new Uint8Array(16);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, 0x4d1e55b2, true);
  dv.setUint16(4, 0xf16f, true);
  dv.setUint16(6, 0x11cf, true);
  b.set([0x88, 0xcb, 0x00, 0x11, 0x11, 0x00, 0x00, 0x30], 8);
  return b;
}

/** Parse VID/PID from a Windows HID device path (fallback if attributes fail). */
export function parseVidPidFromPath(path: string): { vid: number; pid: number } | null {
  const m = /vid_([0-9a-f]{4})&pid_([0-9a-f]{4})/i.exec(path);
  if (m) return { vid: parseInt(m[1], 16), pid: parseInt(m[2], 16) };
  const m2 = /vid&[0-9a-f]*?([0-9a-f]{4})_pid&([0-9a-f]{4})/i.exec(path); // Bluetooth style
  if (m2) return { vid: parseInt(m2[1], 16), pid: parseInt(m2[2], 16) };
  return null;
}

export function pathHash(path: string): string {
  return createHash("sha256").update(path.toLowerCase()).digest("hex").slice(0, 12);
}

/**
 * Pick the best collection of a multi-interface device for config I/O:
 * vendor-defined usage pages (>=0xFF00) first, then consumer/other,
 * boot keyboard/mouse collections last (Windows blocks writes there).
 */
export function interfaceScore(i: Pick<WinHidInterface, "usagePage" | "usage" | "featureReportLength" | "outputReportLength">): number {
  let s = 0;
  const page = i.usagePage ?? 0;
  if (page >= 0xff00) s += 100;
  else if (page === 0x0c) s += 40;
  else if (page === 0x01 && (i.usage === 0x06 || i.usage === 0x02)) s -= 50; // boot kb/mouse
  else if (page !== 0) s += 20;
  if ((i.featureReportLength ?? 0) > 1) s += 10;
  if ((i.outputReportLength ?? 0) > 1) s += 5;
  return s;
}

export function groupInterfaces(ifaces: WinHidInterface[]): Map<string, WinHidInterface[]> {
  const groups = new Map<string, WinHidInterface[]>();
  for (const i of ifaces) {
    const key = `${i.vid}:${i.pid}`;
    const arr = groups.get(key) ?? [];
    arr.push(i);
    groups.set(key, arr);
  }
  for (const arr of groups.values()) arr.sort((a, b) => interfaceScore(b) - interfaceScore(a));
  return groups;
}

/** Pad/prepend report-id byte to fit a Windows report buffer length. */
export function fitReport(report: Uint8Array, bufferLength: number): Uint8Array {
  if (bufferLength <= 0) return report;
  if (report.length === bufferLength) return report;
  if (report.length === bufferLength - 1) {
    const out = new Uint8Array(bufferLength); // report ID 0 prefix
    out.set(report, 1);
    return out;
  }
  if (report.length < bufferLength) {
    const out = new Uint8Array(bufferLength);
    out.set(report, 0);
    return out;
  }
  return report; // longer than caps: send raw, driver decides
}

export function shapeDiagnostics(
  platform: string,
  ifaces: WinHidInterface[],
  errors: WinHidDiagnostics["errors"],
  error: string | null = null,
): WinHidDiagnostics {
  return {
    platform,
    ok: error === null,
    error,
    interfaces: ifaces.map((i) => ({ ...i, pathHash: pathHash(i.path) })),
    errors,
    enumeratedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------- FFI layer
type Ptr = number;
interface WinLibs {
  setupapi: any;
  hid: any;
  kernel32: any;
  ptr: (buf: Uint8Array) => Ptr;
}

let libsCache: WinLibs | null = null;
let libsError: string | null = null;

function loadLibs(): WinLibs {
  if (libsCache) return libsCache;
  if (libsError) throw new Error(libsError);
  try {
    // Dynamic require so non-Windows / test environments never load FFI.
    const { dlopen, FFIType, ptr } = require("bun:ffi");
    const P = FFIType.ptr, I = FFIType.i32, U = FFIType.u32, B = FFIType.bool;
    const setupapi = dlopen("setupapi.dll", {
      SetupDiGetClassDevsW: { args: [P, P, P, U], returns: P },
      SetupDiEnumDeviceInterfaces: { args: [P, P, P, U, P], returns: B },
      SetupDiGetDeviceInterfaceDetailW: { args: [P, P, P, U, P, P], returns: B },
      SetupDiDestroyDeviceInfoList: { args: [P], returns: B },
    });
    const hid = dlopen("hid.dll", {
      HidD_GetAttributes: { args: [P, P], returns: B },
      HidD_GetProductString: { args: [P, P, U], returns: B },
      HidD_GetManufacturerString: { args: [P, P, U], returns: B },
      HidD_GetPreparsedData: { args: [P, P], returns: B },
      HidD_FreePreparsedData: { args: [P], returns: B },
      HidP_GetCaps: { args: [P, P], returns: I },
      HidD_SetFeature: { args: [P, P, U], returns: B },
      HidD_GetFeature: { args: [P, P, U], returns: B },
      HidD_SetNumInputBuffers: { args: [P, U], returns: B },
    });
    const kernel32 = dlopen("kernel32.dll", {
      CreateFileW: { args: [P, U, U, P, U, U, P], returns: P },
      CloseHandle: { args: [P], returns: B },
      GetLastError: { args: [], returns: U },
      WriteFile: { args: [P, P, U, P, P], returns: B },
      ReadFile: { args: [P, P, U, P, P], returns: B },
      CreateEventW: { args: [P, B, B, P], returns: P },
      WaitForSingleObject: { args: [P, U], returns: U },
      GetOverlappedResult: { args: [P, P, P, B], returns: B },
      CancelIoEx: { args: [P, P], returns: B },
    });
    libsCache = { setupapi, hid, kernel32, ptr: (buf) => ptr(buf) as number };
    return libsCache;
  } catch (e) {
    libsError = `Windows FFI 加载失败：${(e as Error).message}`;
    throw new Error(libsError);
  }
}

const GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000;
const FILE_SHARE_READ = 0x1, FILE_SHARE_WRITE = 0x2;
const OPEN_EXISTING = 3;
const FILE_FLAG_OVERLAPPED = 0x40000000;
const DIGCF_PRESENT = 0x2, DIGCF_DEVICEINTERFACE = 0x10;
const ERROR_NO_MORE_ITEMS = 259, ERROR_IO_PENDING = 997;
const INVALID_HANDLE = -1;

function wideString(s: string): Uint8Array {
  const buf = new Uint8Array((s.length + 1) * 2);
  const dv = new DataView(buf.buffer);
  for (let i = 0; i < s.length; i++) dv.setUint16(i * 2, s.charCodeAt(i), true);
  return buf;
}
function readWide(buf: Uint8Array, byteOffset = 0, maxChars = 512): string {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let out = "";
  for (let i = 0; i < maxChars; i++) {
    const off = byteOffset + i * 2;
    if (off + 2 > buf.byteLength) break;
    const c = dv.getUint16(off, true);
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out;
}

export class WindowsHidTransport implements HidTransport {
  readonly platform = "windows-hidd";
  private lastDiagnostics: WinHidDiagnostics | null = null;
  private ifaceCache: WinHidInterface[] = [];
  private cacheAt = 0;

  diagnostics(): WinHidDiagnostics {
    if (!this.lastDiagnostics) this.enumerateInterfaces();
    return this.lastDiagnostics!;
  }

  enumerateInterfaces(force = false): WinHidInterface[] {
    if (!force && this.lastDiagnostics && Date.now() - this.cacheAt < 5000)
      return this.ifaceCache;
    const errors: WinHidDiagnostics["errors"] = [];
    try {
      const { setupapi, kernel32, ptr } = loadLibs();
      const guid = hidInterfaceGuidBytes();
      const devInfo = setupapi.symbols.SetupDiGetClassDevsW(
        ptr(guid), 0, 0, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
      ) as number;
      if (!devInfo || devInfo === INVALID_HANDLE) {
        const code = kernel32.symbols.GetLastError() as number;
        throw new Error(`SetupDiGetClassDevsW 失败，Win32 错误 ${code}`);
      }
      const paths: string[] = [];
      try {
        for (let index = 0; index < 512; index++) {
          const ifaceData = new Uint8Array(WIN_STRUCT.SP_DEVICE_INTERFACE_DATA_SIZE);
          new DataView(ifaceData.buffer).setUint32(0, WIN_STRUCT.SP_DEVICE_INTERFACE_DATA_SIZE, true);
          const ok = setupapi.symbols.SetupDiEnumDeviceInterfaces(
            devInfo, 0, ptr(guid), index, ptr(ifaceData),
          ) as boolean;
          if (!ok) {
            const code = kernel32.symbols.GetLastError() as number;
            if (code !== ERROR_NO_MORE_ITEMS)
              errors.push({ stage: "SetupDiEnumDeviceInterfaces", code, message: `index ${index}` });
            break;
          }
          // First call with null detail to get required size.
          const sizeBuf = new Uint8Array(4);
          setupapi.symbols.SetupDiGetDeviceInterfaceDetailW(
            devInfo, ptr(ifaceData), 0, 0, ptr(sizeBuf), 0,
          );
          const required = new DataView(sizeBuf.buffer).getUint32(0, true);
          const detailSize = Math.max(required, 1024);
          const detail = new Uint8Array(detailSize);
          new DataView(detail.buffer).setUint32(0, WIN_STRUCT.SP_DETAIL_CBSIZE_X64, true);
          const ok2 = setupapi.symbols.SetupDiGetDeviceInterfaceDetailW(
            devInfo, ptr(ifaceData), ptr(detail), detailSize, ptr(sizeBuf), 0,
          ) as boolean;
          if (!ok2) {
            const code = kernel32.symbols.GetLastError() as number;
            errors.push({ stage: "SetupDiGetDeviceInterfaceDetailW", code, message: `index ${index}` });
            continue;
          }
          const path = readWide(detail, WIN_STRUCT.SP_DETAIL_PATH_OFFSET, 1024);
          if (path) paths.push(path);
        }
      } finally {
        setupapi.symbols.SetupDiDestroyDeviceInfoList(devInfo);
      }
      const ifaces = paths.map((p) => this.probeInterface(p, errors));
      this.ifaceCache = ifaces;
      this.cacheAt = Date.now();
      this.lastDiagnostics = shapeDiagnostics(process.platform, ifaces, errors);
      return ifaces;
    } catch (e) {
      this.ifaceCache = [];
      this.cacheAt = Date.now();
      this.lastDiagnostics = shapeDiagnostics(process.platform, [], errors, (e as Error).message);
      return [];
    }
  }

  private openHandle(path: string, access: number, overlapped = false): { handle: number; error: number } {
    const { kernel32, ptr } = loadLibs();
    const wide = wideString(path);
    const handle = kernel32.symbols.CreateFileW(
      ptr(wide), access, FILE_SHARE_READ | FILE_SHARE_WRITE, 0,
      OPEN_EXISTING, overlapped ? FILE_FLAG_OVERLAPPED : 0, 0,
    ) as number;
    if (!handle || handle === INVALID_HANDLE)
      return { handle: 0, error: kernel32.symbols.GetLastError() as number };
    return { handle, error: 0 };
  }

  private probeInterface(path: string, errors: WinHidDiagnostics["errors"]): WinHidInterface {
    const fromPath = parseVidPidFromPath(path);
    const base: WinHidInterface = {
      path, vid: fromPath?.vid ?? 0, pid: fromPath?.pid ?? 0, version: null,
      product: "", manufacturer: "", usagePage: null, usage: null,
      inputReportLength: null, outputReportLength: null, featureReportLength: null,
      openError: null,
    };
    try {
      const { hid, kernel32, ptr } = loadLibs();
      // 0 access works for attributes/strings even on boot collections.
      let { handle, error } = this.openHandle(path, 0);
      if (!handle) ({ handle, error } = this.openHandle(path, GENERIC_READ | GENERIC_WRITE));
      if (!handle) { base.openError = error; return base; }
      try {
        const attr = new Uint8Array(WIN_STRUCT.HIDD_ATTRIBUTES_SIZE);
        new DataView(attr.buffer).setUint32(0, WIN_STRUCT.HIDD_ATTRIBUTES_SIZE, true);
        if (hid.symbols.HidD_GetAttributes(handle, ptr(attr))) {
          const dv = new DataView(attr.buffer);
          base.vid = dv.getUint16(WIN_STRUCT.HIDD_ATTRIBUTES_VID_OFFSET, true);
          base.pid = dv.getUint16(WIN_STRUCT.HIDD_ATTRIBUTES_PID_OFFSET, true);
          base.version = dv.getUint16(WIN_STRUCT.HIDD_ATTRIBUTES_VERSION_OFFSET, true);
        } else {
          errors.push({ stage: "HidD_GetAttributes", code: kernel32.symbols.GetLastError() as number, message: pathHash(path) });
        }
        const strBuf = new Uint8Array(512);
        if (hid.symbols.HidD_GetProductString(handle, ptr(strBuf), strBuf.length))
          base.product = readWide(strBuf, 0, 256);
        strBuf.fill(0);
        if (hid.symbols.HidD_GetManufacturerString(handle, ptr(strBuf), strBuf.length))
          base.manufacturer = readWide(strBuf, 0, 256);
        const preparsedPtr = new BigUint64Array(1);
        if (hid.symbols.HidD_GetPreparsedData(handle, ptr(new Uint8Array(preparsedPtr.buffer)))) {
          const preparsed = Number(preparsedPtr[0]);
          try {
            const caps = new Uint8Array(WIN_STRUCT.HIDP_CAPS_SIZE);
            const status = hid.symbols.HidP_GetCaps(preparsed, ptr(caps)) as number;
            if (status >= 0) {
              const dv = new DataView(caps.buffer);
              base.usage = dv.getUint16(WIN_STRUCT.HIDP_CAPS_USAGE_OFFSET, true);
              base.usagePage = dv.getUint16(WIN_STRUCT.HIDP_CAPS_USAGE_PAGE_OFFSET, true);
              base.inputReportLength = dv.getUint16(WIN_STRUCT.HIDP_CAPS_INPUT_LEN_OFFSET, true);
              base.outputReportLength = dv.getUint16(WIN_STRUCT.HIDP_CAPS_OUTPUT_LEN_OFFSET, true);
              base.featureReportLength = dv.getUint16(WIN_STRUCT.HIDP_CAPS_FEATURE_LEN_OFFSET, true);
            }
          } finally {
            hid.symbols.HidD_FreePreparsedData(preparsed);
          }
        }
      } finally {
        kernel32.symbols.CloseHandle(handle);
      }
    } catch (e) {
      errors.push({ stage: "probe", code: null, message: (e as Error).message });
    }
    return base;
  }

  enumerate(): HidDeviceRef[] {
    const ifaces = this.enumerateInterfaces();
    const out: HidDeviceRef[] = [];
    for (const [, group] of groupInterfaces(ifaces)) {
      const best = group[0];
      out.push({ path: best.path, vid: best.vid, pid: best.pid, name: best.product });
    }
    return out;
  }

  private ifaceFor(device: HidDeviceRef): WinHidInterface | null {
    return this.ifaceCache.find((i) => i.path === device.path)
      ?? this.ifaceCache.find((i) => i.vid === device.vid && i.pid === device.pid)
      ?? null;
  }

  write(device: HidDeviceRef, report: Uint8Array): number {
    const { hid, kernel32, ptr } = loadLibs();
    if (!this.ifaceCache.length) this.enumerateInterfaces();
    const iface = this.ifaceFor(device);
    const path = iface?.path ?? device.path;
    const attempts: { kind: string; run: (h: number) => boolean }[] = [];
    const featureLen = iface?.featureReportLength ?? 0;
    const outputLen = iface?.outputReportLength ?? 0;
    const tryFeature = (h: number) => {
      const buf = fitReport(report, featureLen);
      return hid.symbols.HidD_SetFeature(h, ptr(buf), buf.length) as boolean;
    };
    const tryOutput = (h: number) => {
      const buf = fitReport(report, outputLen);
      const written = new Uint8Array(4);
      const ok = kernel32.symbols.WriteFile(h, ptr(buf), buf.length, ptr(written), 0) as boolean;
      return ok && new DataView(written.buffer).getUint32(0, true) > 0;
    };
    // Exact-length match decides order; otherwise feature first (most
    // vendor config protocols), output as fallback.
    if (outputLen > 0 && report.length === outputLen) attempts.push({ kind: "output", run: tryOutput }, { kind: "feature", run: tryFeature });
    else if (featureLen > 0) attempts.push({ kind: "feature", run: tryFeature }, { kind: "output", run: tryOutput });
    else attempts.push({ kind: "output", run: tryOutput });

    const errs: string[] = [];
    for (const access of [GENERIC_READ | GENERIC_WRITE, 0]) {
      const { handle, error } = this.openHandle(path, access);
      if (!handle) { errs.push(`CreateFile access=0x${access.toString(16)} err=${error}`); continue; }
      try {
        for (const a of attempts) {
          if (a.run(handle)) return report.length;
          errs.push(`${a.kind} err=${kernel32.symbols.GetLastError()}`);
        }
      } finally {
        kernel32.symbols.CloseHandle(handle);
      }
    }
    throw new Error(`HID 写入失败（${errs.join("; ")}）`);
  }

  read(device: HidDeviceRef, size: number, timeoutMs: number): Uint8Array | null {
    try {
      const { hid, kernel32, ptr } = loadLibs();
      if (!this.ifaceCache.length) this.enumerateInterfaces();
      const iface = this.ifaceFor(device);
      const path = iface?.path ?? device.path;
      // Feature read first when the device exposes feature reports.
      const featureLen = iface?.featureReportLength ?? 0;
      if (featureLen > 1) {
        const { handle } = this.openHandle(path, GENERIC_READ | GENERIC_WRITE);
        const h = handle || this.openHandle(path, 0).handle;
        if (h) {
          try {
            const buf = new Uint8Array(Math.max(featureLen, size));
            if (hid.symbols.HidD_GetFeature(h, ptr(buf), featureLen))
              return buf.slice(0, Math.min(buf.length, Math.max(size, featureLen)));
          } finally { kernel32.symbols.CloseHandle(h); }
        }
      }
      // Overlapped input-report read with timeout.
      const { handle } = this.openHandle(path, GENERIC_READ | GENERIC_WRITE, true);
      if (!handle) return null;
      const event = kernel32.symbols.CreateEventW(0, true, false, 0) as number;
      try {
        hid.symbols.HidD_SetNumInputBuffers(handle, 64);
        const buf = new Uint8Array(Math.max(size, iface?.inputReportLength ?? 64));
        const overlapped = new Uint8Array(WIN_STRUCT.OVERLAPPED_SIZE);
        new DataView(overlapped.buffer).setBigUint64(WIN_STRUCT.OVERLAPPED_EVENT_OFFSET, BigInt(event), true);
        const readCount = new Uint8Array(4);
        const ok = kernel32.symbols.ReadFile(handle, ptr(buf), buf.length, ptr(readCount), ptr(overlapped)) as boolean;
        if (!ok) {
          const err = kernel32.symbols.GetLastError() as number;
          if (err !== ERROR_IO_PENDING) return null;
          const wait = kernel32.symbols.WaitForSingleObject(event, Math.max(0, timeoutMs)) as number;
          if (wait !== 0) { // WAIT_OBJECT_0 = 0; timeout = 0x102
            kernel32.symbols.CancelIoEx(handle, ptr(overlapped));
            return null;
          }
        }
        const got = new Uint8Array(4);
        if (!kernel32.symbols.GetOverlappedResult(handle, ptr(overlapped), ptr(got), false)) return null;
        const n = new DataView(got.buffer).getUint32(0, true);
        return n > 0 ? buf.slice(0, n) : null;
      } finally {
        if (event) kernel32.symbols.CloseHandle(event);
        kernel32.symbols.CloseHandle(handle);
      }
    } catch {
      return null;
    }
  }
}
