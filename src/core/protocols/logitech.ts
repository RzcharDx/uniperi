import type { BrandProtocol } from "./types";
/**
 * Logitech HID++ 2.0 — own implementation from protocol facts documented
 * by Solaar/libratbag (GPL, facts only) and PeriHub (MIT).
 * Frame: short 0x10 (7B) / long 0x11 (20B):
 * [0] report id [1] device index (0xff direct/receiver) [2] feature index
 * [3] (function<<4)|swId [4..] params. Feature indices resolved at runtime
 * via root feature 0x0000 getFeature(featureId) -> index in params[0].
 */
export const LOGI_FEATURES = {
  root: 0x0000, featureSet: 0x0001, deviceName: 0x0005,
  batteryStatus: 0x1000, batteryVoltage: 0x1001, unifiedBattery: 0x1004,
  reprogControlsV4: 0x1b04, adjustableDpi: 0x2201, extendedDpi: 0x2202,
  reportRate: 0x8060, extendedReportRate: 0x8061,
  colorLedEffects: 0x8070, rgbEffects: 0x8071, perKeyLighting: 0x8080,
  onboardProfiles: 0x8100, sidetone: 0x8300, equalizer: 0x8310,
} as const;
export function hidppLong(deviceIndex: number, featureIndex: number, fn: number, params: number[], swId = 0x0a): Uint8Array {
  const r = new Uint8Array(20);
  r[0] = 0x11; r[1] = deviceIndex; r[2] = featureIndex;
  r[3] = ((fn & 0x0f) << 4) | (swId & 0x0f);
  r.set(params.slice(0, 16), 4);
  return r;
}
export function hidppShort(deviceIndex: number, featureIndex: number, fn: number, params: number[], swId = 0x0a): Uint8Array {
  const r = new Uint8Array(7);
  r[0] = 0x10; r[1] = deviceIndex; r[2] = featureIndex;
  r[3] = ((fn & 0x0f) << 4) | (swId & 0x0f);
  r.set(params.slice(0, 3), 4);
  return r;
}
export const encodeGetFeatureIndex = (featureId: number, deviceIndex = 0xff) =>
  hidppLong(deviceIndex, 0x00, 0x00, [(featureId >> 8) & 0xff, featureId & 0xff]);
export function decodeFeatureIndex(report: Uint8Array): number | null {
  if (report.length < 5 || (report[0] !== 0x10 && report[0] !== 0x11)) return null;
  return report[4] === 0 ? null : report[4]; // 0 = feature not present
}
/** FeatureSet 0x0001 fn0 getCount, fn1 getFeatureId(index) -> id BE16 + type */
export const encodeFeatureCount = (fi: number, di = 0xff) => hidppLong(di, fi, 0x00, []);
export const encodeFeatureIdAt = (fi: number, index: number, di = 0xff) => hidppLong(di, fi, 0x01, [index]);
export function decodeFeatureIdAt(report: Uint8Array): { id: number; type: number } | null {
  if (report.length < 7) return null;
  return { id: (report[4] << 8) | report[5], type: report[6] };
}
/** Adjustable DPI 0x2201: fn0 getSensorCount, fn1 getDpiList(sensor),
 *  fn2 getDpi(sensor)->BE16, fn3 setDpi(sensor, dpi BE16) */
export const encodeLogiGetDpi = (fi: number, sensor = 0, di = 0xff) => hidppLong(di, fi, 0x02, [sensor]);
export const encodeLogiSetDpi = (fi: number, dpi: number, sensor = 0, di = 0xff) =>
  hidppLong(di, fi, 0x03, [sensor, (dpi >> 8) & 0xff, dpi & 0xff]);
export function decodeLogiDpi(report: Uint8Array): number | null {
  if (report.length < 7) return null;
  const dpi = (report[5] << 8) | report[6];
  return dpi > 0 ? dpi : null;
}
/** Report rate 0x8060: fn0 getRateList -> bitmask (bit0=8ms..bit3=1ms),
 *  fn1 getRate -> interval ms, fn2 setRate(intervalMs). 125/250/500/1000Hz. */
export const LOGI_RATE_MS: Record<number, number> = { 125: 8, 250: 4, 500: 2, 1000: 1 };
export const encodeLogiGetReportRate = (fi: number, di = 0xff) => hidppLong(di, fi, 0x01, []);
export function encodeLogiSetReportRate(fi: number, hz: number, di = 0xff): Uint8Array | null {
  const ms = LOGI_RATE_MS[hz];
  return ms === undefined ? null : hidppLong(di, fi, 0x02, [ms]);
}
export function decodeLogiReportRate(report: Uint8Array): number | null {
  if (report.length < 5 || report[4] === 0) return null;
  return Math.round(1000 / report[4]);
}
/** Extended report rate 0x8061 (2K/4K/8K mice): fn1 get, fn2 set, rate code
 *  documented as interval in 1/8ms units on newer firmware — encoded but
 *  flagged experimental until hardware-verified. */
export function encodeLogiSetExtendedRate(fi: number, hz: number, di = 0xff): Uint8Array | null {
  const code: Record<number, number> = { 1000: 8, 2000: 4, 4000: 2, 8000: 1 };
  return code[hz] === undefined ? null : hidppLong(di, fi, 0x02, [code[hz]]);
}
/** Unified battery 0x1004 fn0 getCapabilities, fn1 getStatus:
 *  params = [level%, nextLevel%, chargingState, ...] */
export const encodeLogiBatteryQuery = (fi: number, di = 0xff) => hidppLong(di, fi, 0x01, []);
export function decodeLogiBattery(report: Uint8Array): number | null {
  if (report.length < 5 || (report[0] !== 0x10 && report[0] !== 0x11)) return null;
  return report[4] <= 100 ? report[4] : null;
}
export function decodeLogiBatteryFull(report: Uint8Array): { level: number; charging: boolean } | null {
  const level = decodeLogiBattery(report);
  if (level === null || report.length < 7) return null;
  return { level, charging: report[6] !== 0x00 }; // 0=discharging,1=charging,2=full-ish per Solaar facts
}
/** Battery status 0x1000 fn0: [level%, next%, status] (older devices) */
export const encodeLogiBatteryStatusQuery = (fi: number, di = 0xff) => hidppLong(di, fi, 0x00, []);
/** Color LED effects 0x8070: fn1 getZoneEffect(zone), fn2 setZoneEffect(
 *  zone, effectId, r,g,b, period BE16, ...). Effect ids: 0 off,1 static,
 *  2 breathing,3 cycle (documented zone-effect layout; verify on hw). */
export const LOGI_LED_EFFECTS = { off: 0, static: 1, breathing: 2, cycle: 3 } as const;
export function encodeLogiSetLighting(fi: number, r: number, g: number, b: number, zone = 0, effect = 1, di = 0xff): Uint8Array {
  return hidppLong(di, fi, 0x02, [zone, effect, r, g, b, 0x00, 0x00]);
}
export const encodeLogiGetLighting = (fi: number, zone = 0, di = 0xff) => hidppLong(di, fi, 0x01, [zone]);
/** Onboard profiles 0x8100: fn0 getInfo, fn1 setMode(1=onboard,2=host),
 *  fn2 getMode, fn3 setCurrentProfile(index), fn4 getCurrentProfile.
 *  Sector read/write (fn5/6, 16B chunks) documented but profile binary
 *  format is per-model — exposed raw, not interpreted. */
export const encodeLogiProfileMode = (fi: number, onboard: boolean, di = 0xff) =>
  hidppLong(di, fi, 0x01, [onboard ? 0x01 : 0x02]);
export const encodeLogiSetCurrentProfile = (fi: number, index: number, di = 0xff) =>
  hidppLong(di, fi, 0x03, [index]);
export const encodeLogiReadSector = (fi: number, sector: number, offset: number, di = 0xff) =>
  hidppLong(di, fi, 0x05, [(sector >> 8) & 0xff, sector & 0xff, (offset >> 8) & 0xff, offset & 0xff]);
/** Headset sidetone 0x8300 fn1 set(level 0..100 mapped by device),
 *  equalizer 0x8310 fn2 set bands (signed dB bytes). Documented feature
 *  ids; exact scaling per model — partial. */
export const encodeLogiSidetone = (fi: number, level: number, di = 0xff) =>
  hidppLong(di, fi, 0x01, [Math.max(0, Math.min(100, Math.round(level)))]);
export const encodeLogiEq = (fi: number, bandsDb: number[], di = 0xff) =>
  hidppLong(di, fi, 0x02, bandsDb.slice(0, 10).map((v) => Math.max(-12, Math.min(12, Math.round(v))) & 0xff));

export const logitechProtocol: BrandProtocol = {
  id: "logitech", brand: "Logitech 罗技", status: "partial",
  reference: "Solaar/libratbag HID++ facts (GPL, no code copied); PeriHub (MIT)",
  features: { dpi: "implemented", polling: "implemented", battery: "implemented", lighting: "partial", profiles: "partial", remap: "partial", sidetone: "partial", eq: "partial" },
  // Feature index 0 placeholder: transport resolves via discovery first.
  encodeSetDpi: (dpi) => encodeLogiSetDpi(0x00, dpi),
  encodeSetPollingRate: (hz) => encodeLogiSetReportRate(0x00, hz) ?? encodeLogiSetExtendedRate(0x00, hz),
  encodeSetLighting: (r, g, b) => encodeLogiSetLighting(0x00, r, g, b),
  encodeBatteryQuery: () => encodeLogiBatteryQuery(0x00),
  decodeBattery: decodeLogiBattery,
  encodeSetSidetone: (l) => encodeLogiSidetone(0x00, l),
  encodeSetEq: (bands) => encodeLogiEq(0x00, bands),
};
