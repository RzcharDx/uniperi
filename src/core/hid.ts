import { readdirSync, readFileSync, existsSync } from "node:fs";
import { matchDevice } from "./device-db";
import { capabilitiesFor } from "./protocols/index";
import type { DeviceKind } from "./types";
import type { DeviceInfo } from "./types";
import {
  WindowsHidTransport, groupInterfaces, shapeDiagnostics,
  type WinHidDiagnostics, type WinHidInterface,
} from "./windows-hid";

/**
 * Real HID enumeration.
 * Windows: SetupAPI + HidD via Bun FFI (windows-hid.ts) — enumerates
 * every HID interface, groups collections per VID/PID, matches the
 * full catalog. Linux: /sys/bus/hid/devices. macOS: not yet (demo).
 * Failures never crash: diagnostics carry the error, GUI shows demo.
 */
let winTransport: WindowsHidTransport | null = null;
export function windowsTransport(): WindowsHidTransport {
  return (winTransport ??= new WindowsHidTransport());
}

/** Map enumerated Windows interfaces to GUI devices (pure, tested). */
export function devicesFromInterfaces(ifaces: WinHidInterface[]): DeviceInfo[] {
  const out: DeviceInfo[] = [];
  for (const [, group] of groupInterfaces(ifaces)) {
    const best = group[0];
    if (!best.vid && !best.pid) continue;
    const product = group.find((g) => g.product)?.product ?? "";
    const match = matchDevice(best.vid, best.pid, product);
    if (!match) continue; // not a known peripheral brand/catalog entry
    // Boot collections tell the kind even when the model is not exact.
    let kind: DeviceKind = match.kind;
    if (kind === "unknown") {
      if (group.some((g) => g.usagePage === 0x01 && g.usage === 0x02)) kind = "mouse";
      else if (group.some((g) => g.usagePage === 0x01 && g.usage === 0x06)) kind = "keyboard";
    }
    const capabilities = kind !== match.kind
      ? capabilitiesFor(`${match.brand} ${product}`, kind)
      : match.capabilities;
    out.push({
      id: `hid-${best.vid.toString(16)}-${best.pid.toString(16)}`,
      brand: match.brand,
      model: match.exact ? match.model : product || match.model,
      kind,
      vid: best.vid, pid: best.pid,
      connection: /bluetooth|bth/i.test(best.path) ? "bluetooth"
        : /receiver|wireless|dongle/i.test(product) ? "wireless-2.4g" : "wired",
      battery: null,
      source: "hid",
      adapterId: match.adapterId,
      capabilities,
    });
  }
  return out;
}

export function enumerateHidDevices(): DeviceInfo[] {
  if (process.platform === "win32") {
    try {
      return devicesFromInterfaces(windowsTransport().enumerateInterfaces());
    } catch {
      return [];
    }
  }
  if (process.platform !== "linux") return [];
  const base = "/sys/bus/hid/devices";
  if (!existsSync(base)) return [];
  const out: DeviceInfo[] = [];
  const seen = new Set<string>();
  for (const entry of readdirSync(base)) {
    try {
      const uevent = readFileSync(`${base}/${entry}/uevent`, "utf8");
      const idLine = uevent.split("\n").find((l) => l.startsWith("HID_ID="));
      const nameLine = uevent.split("\n").find((l) => l.startsWith("HID_NAME="));
      if (!idLine) continue;
      const parts = idLine.slice(7).split(":");
      const vid = parseInt(parts[1], 16);
      const pid = parseInt(parts[2], 16);
      const hidName = nameLine ? nameLine.slice(9).trim() : "";
      const match = matchDevice(vid, pid, hidName);
      if (!match) continue;
      const key = `${vid}:${pid}:${hidName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `hid-${vid.toString(16)}-${pid.toString(16)}`,
        brand: match.brand,
        model: match.model,
        kind: match.kind,
        vid, pid,
        connection: /receiver|wireless/i.test(hidName) ? "wireless-2.4g" : "wired",
        battery: null,
        source: "hid",
        adapterId: match.adapterId,
        capabilities: match.capabilities,
      });
    } catch {
      // unreadable entry — skip
    }
  }
  return out;
}

export function hidDiagnostics(): WinHidDiagnostics & { matchedDevices: number } {
  if (process.platform === "win32") {
    const t = windowsTransport();
    const ifaces = t.enumerateInterfaces(true);
    return { ...t.diagnostics(), matchedDevices: devicesFromInterfaces(ifaces).length };
  }
  const devices = enumerateHidDevices();
  return {
    ...shapeDiagnostics(process.platform, [], [],
      process.platform === "linux" ? null : `${process.platform} 暂无原生 HID 枚举，显示演示设备`),
    matchedDevices: devices.length,
  };
}
