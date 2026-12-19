import type { BrandProtocol } from "./types";
/**
 * Dareu TG/HS keyboards (达尔优 EK75/COOL60 HE etc., VID 0x260D) —
 * own implementation from OpenKey dareu-tg family facts (MIT; facts
 * from Dareu official web driver). 64-byte feature reports, header
 * [target, size, class, cmd|(0x80 GET/0x00 SET), profileId, 0,
 * ...payload]. Classes: DEVICE0 KEY1 LIGHTING3 PROFILE5 POWER7
 * MAGNETIC13. Lighting cmds: EFFECT2 BRIGHTNESS3. Device cmds:
 * FW_VER0 POLLING_PERIOD4. Power: BAT_STATUS0.
 * Polling period id tables: FS [125:8,250:4,500:2,1000:1],
 * HS [125:64,250:32,500:16,1000:8,2000:4,4000:2,8000:1].
 * Chinese-keyboard framework: AJAZZ (Sonix), RK, AULA, Akko families
 * are catalogued with family ids; only families with documented
 * report layouts get encoders here (Dareu TG first).
 */
export function dareuPacket(cls: number, cmd: number, payload: number[] = [], get = false, profile = 0): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = 0; r[1] = 6 + payload.length; r[2] = cls;
  r[3] = cmd | (get ? 0x80 : 0x00); r[4] = profile; r[5] = 0;
  r.set(payload.slice(0, 58), 6);
  return r;
}
export const encodeDareuFwQuery = () => dareuPacket(0, 0, [], true);
export const encodeDareuBatteryQuery = () => dareuPacket(7, 0, [], true);
export function decodeDareuBattery(report: Uint8Array): number | null {
  if (report.length < 7 || (report[0] & 0x0f) !== 2) return null;
  return report[6] <= 100 ? report[6] : null;
}
export const DAREU_POLLING_FS: Record<number, number> = { 125: 8, 250: 4, 500: 2, 1000: 1 };
export const DAREU_POLLING_HS: Record<number, number> = { 125: 64, 250: 32, 500: 16, 1000: 8, 2000: 4, 4000: 2, 8000: 1 };
export const encodeDareuPolling = (hz: number, highSpeed = true) => {
  const id = (highSpeed ? DAREU_POLLING_HS : DAREU_POLLING_FS)[hz];
  return id === undefined ? null : dareuPacket(0, 4, [id]);
};
export const encodeDareuBrightness = (pct: number) =>
  dareuPacket(3, 3, [Math.max(0, Math.min(100, Math.round(pct)))]);
export const encodeDareuEffect = (effectId: number, r: number, g: number, b: number) =>
  dareuPacket(3, 2, [effectId, r, g, b]);
export const dareuProtocol: BrandProtocol = {
  id: "dareu", brand: "Dareu 达尔优", status: "partial",
  reference: "OpenKey dareu-tg family (MIT facts from Dareu official web driver), own implementation",
  features: { polling: "implemented", lighting: "partial", battery: "partial", remap: "partial", actuation: "partial" },
  encodeSetPollingRate: (hz) => encodeDareuPolling(hz),
  encodeSetLighting: (r, g, b) => encodeDareuEffect(1, r, g, b),
  encodeBatteryQuery: encodeDareuBatteryQuery,
  decodeBattery: decodeDareuBattery,
};
