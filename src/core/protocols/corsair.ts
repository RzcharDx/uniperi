import type { BrandProtocol } from "./types";
/**
 * Corsair — own implementation from ckb-next/OpenRGB protocol facts
 * (GPL, no code copied) and PeriHub (MIT).
 * Generations: Legacy / NXP (64-byte HID, K70/K95/M65 era) / Bragi
 * (newer wireless & 8K devices, 1024-byte reports on some models,
 * 64-byte on others). Documented NXP facts: 0x0e = read commands
 * (0x0e 0x01 firmware init/read), device echoes first bytes.
 * Bragi framing: [cmd, sub, ...] with GET/SET property model; property
 * ids vary per device family and are only partly published, so Bragi
 * writes are encoded behind explicit experimental helpers and the
 * brand status stays partial. Lighting direct mode via OpenRGB facts:
 * software lighting requires entering software mode first.
 */
export function corsairReport(bytes: number[], size: 64 | 1024 = 64): Uint8Array {
  const r = new Uint8Array(size);
  r.set(bytes.slice(0, size));
  return r;
}
export const encodeCorsairFirmwareQuery = () => corsairReport([0x0e, 0x01]);
export const encodeCorsairRead = (sub: number, args: number[] = []) => corsairReport([0x0e, sub, ...args]);
/** Bragi property access (experimental): cmd 0x08 = get property,
 *  0x09 = set property in published Bragi notes; property id BE16. */
export const BRAGI_PROPS = { batteryLevel: 0x0f, dpi: 0x20, pollingRate: 0x22, brightness: 0x30 } as const;
export function encodeBragiGet(prop: number, size: 64 | 1024 = 64): Uint8Array {
  return corsairReport([0x08, 0x00, (prop >> 8) & 0xff, prop & 0xff], size);
}
export function encodeBragiSet(prop: number, value: number[], size: 64 | 1024 = 64): Uint8Array {
  return corsairReport([0x09, 0x00, (prop >> 8) & 0xff, prop & 0xff, ...value], size);
}
export const encodeCorsairBatteryQuery = () => encodeBragiGet(BRAGI_PROPS.batteryLevel);
export function decodeCorsairBattery(report: Uint8Array): number | null {
  if (report.length < 6) return null;
  const level = report[4];
  return level <= 100 ? level : null;
}
export const encodeCorsairDpiExperimental = (dpi: number) =>
  encodeBragiSet(BRAGI_PROPS.dpi, [(dpi >> 8) & 0xff, dpi & 0xff]);
export const encodeCorsairPollingExperimental = (hz: number) =>
  encodeBragiSet(BRAGI_PROPS.pollingRate, [(hz >> 8) & 0xff, hz & 0xff]);
export const corsairProtocol: BrandProtocol = {
  id: "corsair", brand: "Corsair 海盗船", status: "partial",
  reference: "ckb-next/OpenRGB protocol facts (GPL, no code copied); PeriHub (MIT)",
  features: { battery: "partial", dpi: "partial", polling: "partial", lighting: "stub", remap: "stub", profiles: "stub" },
  encodeSetDpi: encodeCorsairDpiExperimental,
  encodeSetPollingRate: encodeCorsairPollingExperimental,
  encodeSetLighting: () => null, // needs software-mode + per-model LED map; use OpenRGB adapter
  encodeBatteryQuery: encodeCorsairBatteryQuery,
  decodeBattery: decodeCorsairBattery,
};
