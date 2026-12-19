import { readdirSync, readFileSync, existsSync, openSync, writeSync, readSync, closeSync } from "node:fs";
import { WindowsHidTransport } from "./windows-hid";
/**
 * HID transport abstraction.
 * Windows: SetupAPI + HidD via Bun FFI (windows-hid.ts).
 * Linux: hidraw (/dev/hidraw*) matched via /sys/class/hidraw uevent.
 * macOS (IOHIDDeviceSetReport): documented stub, fails loudly.
 * WebHID: browser-only alternative, noted in docs/protocol-notes.md.
 */
export interface HidDeviceRef { path: string; vid: number; pid: number; name: string; }
export interface HidTransport {
  readonly platform: string;
  enumerate(): HidDeviceRef[];
  /** Send an output/feature report; returns bytes written. */
  write(device: HidDeviceRef, report: Uint8Array): number;
  /** Read one input report with timeout; null on timeout. */
  read(device: HidDeviceRef, size: number, timeoutMs: number): Uint8Array | null;
}
export class LinuxHidrawTransport implements HidTransport {
  readonly platform = "linux-hidraw";
  enumerate(): HidDeviceRef[] {
    const base = "/sys/class/hidraw";
    if (!existsSync(base)) return [];
    const out: HidDeviceRef[] = [];
    for (const entry of readdirSync(base)) {
      try {
        const uevent = readFileSync(`${base}/${entry}/device/uevent`, "utf8");
        const id = uevent.split("\n").find((l) => l.startsWith("HID_ID="));
        const name = uevent.split("\n").find((l) => l.startsWith("HID_NAME="));
        if (!id) continue;
        const parts = id.slice(7).split(":");
        out.push({ path: `/dev/${entry}`, vid: parseInt(parts[1], 16), pid: parseInt(parts[2], 16), name: name ? name.slice(9).trim() : "" });
      } catch { /* skip unreadable */ }
    }
    return out;
  }
  write(device: HidDeviceRef, report: Uint8Array): number {
    const fd = openSync(device.path, "r+");
    try { return writeSync(fd, report); } finally { closeSync(fd); }
  }
  read(device: HidDeviceRef, size: number, timeoutMs: number): Uint8Array | null {
    // Blocking read with deadline via non-blocking poll loop is left to
    // the native shell; here we do a single best-effort read.
    void timeoutMs;
    const fd = openSync(device.path, "r+");
    try {
      const buf = Buffer.alloc(size);
      const n = readSync(fd, buf, 0, size, null);
      return n > 0 ? new Uint8Array(buf.subarray(0, n)) : null;
    } catch { return null; } finally { closeSync(fd); }
  }
}
export class UnsupportedTransport implements HidTransport {
  constructor(readonly platform: string, private todo: string) {}
  enumerate(): HidDeviceRef[] { return []; }
  write(): number { throw new Error(`${this.platform} HID 写入未实现：${this.todo}`); }
  read(): Uint8Array | null { throw new Error(`${this.platform} HID 读取未实现：${this.todo}`); }
}
export function defaultTransport(): HidTransport {
  if (process.platform === "linux") return new LinuxHidrawTransport();
  if (process.platform === "win32") return new WindowsHidTransport();
  if (process.platform === "darwin")
    return new UnsupportedTransport("macos-iohid", "需 IOHIDManager/IOHIDDeviceSetReport 原生绑定（Tauri/Rust 壳）");
  return new UnsupportedTransport(process.platform, "未知平台");
}
/** In-memory transport for tests/demo: records writes, replays reads. */
export class MockTransport implements HidTransport {
  readonly platform = "mock";
  writes: { device: HidDeviceRef; report: Uint8Array }[] = [];
  private replies: Uint8Array[] = [];
  constructor(private devices: HidDeviceRef[] = []) {}
  queueReply(report: Uint8Array) { this.replies.push(report); }
  enumerate() { return this.devices; }
  write(device: HidDeviceRef, report: Uint8Array) { this.writes.push({ device, report }); return report.length; }
  read() { return this.replies.shift() ?? null; }
}
