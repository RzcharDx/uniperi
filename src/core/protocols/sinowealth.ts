import type { BrandProtocol } from "./types";
/**
 * SinoWealth-chip mice (Glorious Model O/D, Redragon, many Holtek/
 * SinoWealth OEM mice) — own implementation from libratbag
 * driver-sinowealth.c facts (MIT).
 * Command report (6 bytes): [0x05 report id, cmd, params...]
 * cmd: FW 0x01, PROFILE 0x02 (param=index+1), GET_CONFIG 0x11,
 * GET_BUTTONS 0x12, DEBOUNCE 0x1A, GET_CONFIG2 0x21, GET_CONFIG3 0x31.
 * Config blob: report id 0x04, 520 bytes; DPI raw = dpi/100 (step 100);
 * report-rate raw map {1:125,2:250,3:500,4:1000}.
 * Full config-blob rewrite needs read-modify-write of the whole blob,
 * so DPI/polling are exposed as raw value codecs + config fetch;
 * direct set encoders return null rather than fabricate a blob.
 */
export const SINOWEALTH_RATES: Record<number, number> = { 125: 1, 250: 2, 500: 3, 1000: 4 };
export const encodeSinowealthCmd = (cmd: number, params: number[] = []) => {
  const r = new Uint8Array(6); r[0] = 0x05; r[1] = cmd; r.set(params.slice(0, 4), 2); return r;
};
export const encodeSinowealthGetConfig = () => encodeSinowealthCmd(0x11);
export const encodeSinowealthGetButtons = () => encodeSinowealthCmd(0x12);
export const encodeSinowealthFwQuery = () => encodeSinowealthCmd(0x01);
export const encodeSinowealthSetProfile = (i: number) => encodeSinowealthCmd(0x02, [i + 1]);
export const sinowealthDpiRaw = (dpi: number) => Math.max(1, Math.min(255, Math.round(dpi / 100)));
export const sinowealthDpiFromRaw = (raw: number) => raw * 100;
export const sinowealthRateRaw = (hz: number) => SINOWEALTH_RATES[hz] ?? null;
export function sinowealthRateFromRaw(raw: number): number | null {
  const inv = Object.entries(SINOWEALTH_RATES).find(([, v]) => v === raw);
  return inv ? Number(inv[0]) : null;
}
export const sinowealthProtocol: BrandProtocol = {
  id: "sinowealth", brand: "Glorious/红龙等 SinoWealth 芯片鼠标", status: "partial",
  reference: "libratbag driver-sinowealth (MIT facts), own implementation",
  features: { dpi: "partial", polling: "partial", lighting: "partial", profiles: "implemented", remap: "partial" },
  // Config-blob read-modify-write required; no honest single-report set.
  encodeSetDpi: () => null,
  encodeSetPollingRate: () => null,
  encodeSetLighting: () => null,
};
