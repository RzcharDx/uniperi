import type { BrandProtocol } from "./types";
import { encodeLogiSidetone, encodeLogiEq } from "./logitech";
/**
 * Headsets — own implementation from HeadsetControl protocol facts
 * (GPL, no code copied) + kernel hid-steelseries notes.
 * SteelSeries Arctis: 64B reports, report id 0x06 (Nova Pro/Arctis 7),
 * 0x01 (Omni). Battery: Arctis 7 [06 18] -> [06 18 level ...];
 * Nova Pro [06 b0]; settings block [06 20] -> sidetone at [18],
 * chatmix game/chat at [20]/[21]. Arctis 1: [06 12]. Arctis 9: [00 20].
 * Logitech G headsets: HID++ sidetone 0x8300 / EQ 0x8310 (logitech.ts).
 * Corsair Void/Virtuoso, HyperX Cloud, Razer BlackShark: battery/sidetone
 * report layouts are model-specific and only partly published; encoders
 * below cover documented battery queries, writes stay adapter-backed.
 */
export function arctisReport(bytes: number[]): Uint8Array {
  const r = new Uint8Array(64);
  r.set(bytes.slice(0, 64));
  return r;
}
export const encodeArctisBatteryQuery = (model: "arctis7" | "novaPro" | "arctis1" | "arctis9" = "novaPro") =>
  arctisReport(model === "arctis7" ? [0x06, 0x18] : model === "arctis1" ? [0x06, 0x12] : model === "arctis9" ? [0x00, 0x20] : [0x06, 0xb0]);
export function decodeArctisBattery(report: Uint8Array): number | null {
  if (report.length < 3) return null;
  const level = report[2];
  return level <= 100 ? level : null;
}
export const encodeArctisSettingsQuery = () => arctisReport([0x06, 0x20]);
export function decodeArctisSettings(report: Uint8Array): { sidetone: number; chatmixGame: number; chatmixChat: number } | null {
  if (report.length < 22 || report[0] !== 0x06 || report[1] !== 0x20) return null;
  return { sidetone: report[18], chatmixGame: report[20], chatmixChat: report[21] };
}
/** Sidetone write: Nova Pro levels 0..3 (off/low/med/high) via [06 39 lvl]
 *  on older Arctis; mapped from 0..100. Verify per model on hardware. */
export const encodeArctisSidetone = (level0to100: number) =>
  arctisReport([0x06, 0x39, Math.round((Math.max(0, Math.min(100, level0to100)) / 100) * 3)]);
export const encodeArctisSave = () => arctisReport([0x06, 0x09]);
/** MCHOSE V9 Pro battery: HeadsetControl lists battery support; report
 *  layout not published in sources we can cite — query stub. */
export const headsetProtocol: BrandProtocol = {
  id: "headset-generic", brand: "耳机（通用）", status: "partial",
  reference: "HeadsetControl protocol facts (GPL, no code copied); kernel hid-steelseries notes",
  features: { battery: "partial", sidetone: "partial", eq: "partial", chatmix: "partial", lighting: "stub" },
  encodeBatteryQuery: () => encodeArctisBatteryQuery(),
  decodeBattery: decodeArctisBattery,
  encodeSetSidetone: encodeArctisSidetone,
  encodeSetEq: () => null, // EQ is per-model (Arctis presets / Logitech 0x8310); see logitech module
};
export { encodeLogiSidetone, encodeLogiEq };
