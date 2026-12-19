import type { BrandProtocol } from "./types";
/**
 * MCHOSE 迈从 — two documented families, own implementation from facts:
 * (a) A5 gen1 (2023, Nordic): 64-byte feature reports, usage page 0xFFFF.
 *     Battery: cmd 0x83 page 0, reply marker 0xA1 (z750sasr web driver /
 *     HaloBattery facts). Settings pages exist but byte map is only
 *     partially published — DPI/polling writes stay stub for gen1.
 * (b) Realtek family (A5 V2 Ultra/K7/G3 V2, VID 0x3837): vendor feature
 *     report with inverted payload; K7 V2 Ultra+ 64B report 0x4D,
 *     device-info cmd 0x0900 on usage FF01:0001 (BatteryHub/M HUB facts).
 * V9 Pro headset battery via HeadsetControl facts (see headset.ts).
 */
export function mchoseA5Report(cmd: number, page: number, data: number[] = []): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = cmd; r[1] = page;
  r.set(data.slice(0, 62), 2);
  return r;
}
export const encodeMchoseA5BatteryQuery = () => mchoseA5Report(0x83, 0x00);
export function decodeMchoseA5Battery(report: Uint8Array): number | null {
  if (report.length < 4 || report[0] !== 0xa1) return null;
  // Level byte position documented as reply payload[1]; charging flag next.
  const level = report[2];
  return level <= 100 ? level : null;
}
/** Realtek family: payload bytes are bitwise-inverted on the wire. */
export function mchoseRealtekReport(cmdHi: number, cmdLo: number, data: number[] = [], reportId = 0x4d): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = reportId; r[1] = cmdHi; r[2] = cmdLo;
  data.slice(0, 61).forEach((b, i) => { r[3 + i] = (~b) & 0xff; });
  return r;
}
export const encodeMchoseDeviceInfoQuery = () => mchoseRealtekReport(0x09, 0x00);
export function decodeMchoseRealtekBattery(report: Uint8Array): number | null {
  if (report.length < 6) return null;
  const level = (~report[5]) & 0xff; // inverted payload
  return level <= 100 ? level : null;
}
export const mchoseProtocol: BrandProtocol = {
  id: "mchose", brand: "MCHOSE 迈从", status: "partial",
  reference: "A5 gen1 web-driver + BatteryHub/M HUB protocol facts (no code copied); OpenMouse AGPL facts only",
  features: { battery: "partial", dpi: "stub", polling: "stub", lighting: "stub", remap: "stub", profiles: "stub" },
  encodeSetDpi: () => null, // settings page map not fully published; needs capture
  encodeSetPollingRate: () => null,
  encodeSetLighting: () => null,
  encodeBatteryQuery: encodeMchoseA5BatteryQuery,
  decodeBattery: decodeMchoseA5Battery,
};
