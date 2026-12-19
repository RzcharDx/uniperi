import type { BrandProtocol } from "./types";
/**
 * SteelSeries mice/keyboards — own implementation from rivalcfg (GPL,
 * facts only) / PeriHub (MIT) / community HID notes.
 * Two mouse generations:
 *  - 32-byte (Rival 3 gen1 1038:184c, Rival 100/110...): commands are
 *    [cmd, 0x00, ...] output reports; polling 0x04, color 0x05,
 *    effect 0x06, buttons 0x07, save 0x09, DPI 0x0b, firmware 0x10.
 *  - 64-byte (Rival 3 gen2, Aerox, Prime...): [cmd, ...]; color 0x21,
 *    effect 0x22, buttons 0x2a, polling 0x2b, DPI 0x2d/0x34, battery
 *    0x92. Wireless receivers set the 0x40 bit on opcodes.
 * Polling codes both gens: 1000=1, 500=2, 250=3, 125=4.
 * TrueMove DPI byte is non-linear: byte ~= dpi/43.1 (200->0x04,
 * 800->0x12, 1600->0x24, 8500->0xc5 documented anchor points).
 */
export const SS_POLLING: Record<number, number> = { 1000: 1, 500: 2, 250: 3, 125: 4 };
export function ssReport(size: 32 | 64, bytes: number[]): Uint8Array {
  const r = new Uint8Array(size);
  r.set(bytes.slice(0, size));
  return r;
}
export const ssDpiByte = (dpi: number) => Math.max(0, Math.min(255, Math.round(dpi / 43.1)));
export const ssByteDpi = (b: number) => Math.round((b * 43.1) / 100) * 100;
export function encodeSsPolling(hz: number, gen: 32 | 64 = 64, wireless = false): Uint8Array | null {
  const code = SS_POLLING[hz];
  if (code === undefined) return null;
  if (gen === 32) return ssReport(32, [0x04, 0x00, code]);
  return ssReport(64, [(wireless ? 0x6b : 0x2b), code]);
}
export function encodeSsDpiPresets(dpis: number[], active: number, gen: 32 | 64 = 64, wireless = false): Uint8Array {
  if (gen === 32) return ssReport(32, [0x0b, 0x00, dpis.length, active + 1, ...dpis.map(ssDpiByte)]);
  // 64B gen2: 0x34 count active x1 y1 x2 y2... (per-axis bytes)
  const bytes = [wireless ? 0x74 : 0x34, dpis.length, active];
  for (const d of dpis) bytes.push(ssDpiByte(d), ssDpiByte(d));
  return ssReport(64, bytes);
}
export function encodeSsColor(r: number, g: number, b: number, gen: 32 | 64 = 64, wireless = false): Uint8Array {
  if (gen === 32) return ssReport(32, [0x05, 0x00, r, g, b]);
  // 0x21 mask(0xff=all zones) then RGB per zone x3
  return ssReport(64, [wireless ? 0x61 : 0x21, 0xff, r, g, b, r, g, b, r, g, b]);
}
export const SS_EFFECTS = { rainbow: 0, breathFast: 1, breath: 2, breathSlow: 3, steady: 4, rainbowBreath: 5, disco: 6 } as const;
export const encodeSsEffect = (effect: number, gen: 32 | 64 = 32) =>
  gen === 32 ? ssReport(32, [0x06, 0x00, effect]) : ssReport(64, [0x22, 0xff]);
export const encodeSsSave = (gen: 32 | 64 = 32) =>
  gen === 32 ? ssReport(32, [0x09, 0x00]) : ssReport(64, [0x29]);
export const encodeSsBatteryQuery = (wireless = true) => ssReport(64, [wireless ? 0xd2 : 0x92]);
export function decodeSsBattery(report: Uint8Array): number | null {
  if (report.length < 3) return null;
  const level = report[2];
  return level <= 100 ? level : null;
}
/** Apex keyboards: per-key direct lighting frames start 0x61 (documented
 *  on Apex Pro TKL Wireless Gen3 captures); actuation/rapid-trigger
 *  commands are model-specific and not fully published — stub. */
export function encodeSsApexDirectFrame(colors: [number, number, number][]): Uint8Array {
  const bytes = [0x61];
  for (const [r, g, b] of colors.slice(0, 85)) bytes.push(r, g, b);
  const r = new Uint8Array(256);
  r.set(bytes.slice(0, 256));
  return r;
}
export const steelseriesProtocol: BrandProtocol = {
  id: "steelseries", brand: "SteelSeries 赛睿", status: "partial",
  reference: "rivalcfg protocol facts (GPL, no code copied); PeriHub (MIT); community HID notes",
  features: { dpi: "implemented", polling: "implemented", lighting: "implemented", battery: "partial", remap: "partial", actuation: "stub", profiles: "partial" },
  encodeSetDpi: (dpi) => encodeSsDpiPresets([dpi], 0),
  encodeSetPollingRate: (hz) => encodeSsPolling(hz),
  encodeSetLighting: (r, g, b) => encodeSsColor(r, g, b),
  encodeBatteryQuery: () => encodeSsBatteryQuery(),
  decodeBattery: decodeSsBattery,
};
