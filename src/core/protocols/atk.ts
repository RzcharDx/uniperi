import type { BrandProtocol } from "./types";
/**
 * ATK / VXE / VGN mice (Compx-family) — own implementation from protocol
 * facts published by community reverse-engineering projects (MyATxMouse-
 * Control / atkctl / vxe-ctl READMEs; OpenMouse AGPL facts only).
 * 17-byte report on usage page 0xFF02:
 * [0]=0x08 report id [1]=cmd (0x04 battery, 0x07 set EEPROM, 0x08 get
 * EEPROM, 0x10 device id) [2]=status [3..4]=EEPROM addr BE [5]=len
 * [6..15]=data [16]=checksum (0x55 - sum(bytes0..15)) & 0xff.
 * EEPROM map: 0x00 polling [v,0x55-v]; 0x02 stage count; 0x04 active
 * stage [v,0x55-v]; 0x0C+n*4 DPI stage [x,y,mult,crc],
 * DPI=(x+1)*10*((mult&0x0f)+1); 0x2C+n*4 stage color [r,g,b,crc].
 */
export function atkChecksum(report: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < 16; i++) sum += report[i];
  return (0x55 - sum) & 0xff;
}
export function atkReport(cmd: number, addr: number, data: number[]): Uint8Array {
  const r = new Uint8Array(17);
  r[0] = 0x08; r[1] = cmd; r[2] = 0x00;
  r[3] = (addr >> 8) & 0xff; r[4] = addr & 0xff;
  r[5] = Math.min(data.length, 10);
  r.set(data.slice(0, 10), 6);
  r[16] = atkChecksum(r);
  return r;
}
export const atkGetEeprom = (addr: number, len: number) => atkReport(0x08, addr, new Array(Math.min(len, 10)).fill(0));
export const atkSetEeprom = (addr: number, data: number[]) => atkReport(0x07, addr, data);
const pair = (v: number) => [v & 0xff, (0x55 - v) & 0xff];
export const ATK_POLLING: Record<number, number> = { 125: 8, 250: 4, 500: 2, 1000: 1, 2000: 0x10, 4000: 0x20, 8000: 0x40 };
export function encodeAtkPolling(hz: number): Uint8Array | null {
  const v = ATK_POLLING[hz];
  return v === undefined ? null : atkSetEeprom(0x00, pair(v));
}
export function decodeAtkPolling(report: Uint8Array): number | null {
  const inv = Object.entries(ATK_POLLING).find(([, v]) => v === report[6]);
  return inv ? Number(inv[0]) : null;
}
/** Encode DPI into stage bytes: choose mult so x fits a byte, step 50. */
export function encodeAtkDpiValue(dpi: number): [number, number, number, number] {
  const target = Math.max(50, Math.round(dpi / 50) * 50);
  for (let mult = 0; mult <= 0x0f; mult++) {
    const unit = 10 * (mult + 1);
    if (target % unit === 0) {
      const x = target / unit - 1;
      if (x >= 0 && x <= 255) {
        const crc = (0x55 - (x + x + mult)) & 0xff;
        return [x, x, mult, crc];
      }
    }
  }
  const x = Math.min(255, Math.round(target / 10) - 1);
  return [x, x, 0, (0x55 - (x + x)) & 0xff];
}
export function decodeAtkDpiValue(bytes: ArrayLike<number>): number {
  return (bytes[0] + 1) * 10 * ((bytes[2] & 0x0f) + 1);
}
export const encodeAtkDpiStage = (stage: number, dpi: number) =>
  atkSetEeprom(0x0c + stage * 4, encodeAtkDpiValue(dpi));
export const encodeAtkActiveStage = (stage: number) => atkSetEeprom(0x04, pair(stage));
export const encodeAtkStageCount = (count: number) => atkSetEeprom(0x02, pair(count));
export const encodeAtkStageColor = (stage: number, r: number, g: number, b: number) =>
  atkSetEeprom(0x2c + stage * 4, [r, g, b, (0x55 - (r + g + b)) & 0xff]);
export const encodeAtkBatteryQuery = () => atkReport(0x04, 0x0000, []);
export function decodeAtkBattery(report: Uint8Array): number | null {
  if (report.length < 8 || report[1] !== 0x04) return null;
  return report[6] <= 100 ? report[6] : null;
}
export const encodeAtkDeviceIdQuery = () => atkReport(0x10, 0x0000, []);
export const atkProtocol: BrandProtocol = {
  id: "atk", brand: "ATK", status: "partial",
  reference: "Community ATK/VXE protocol facts (MyATxMouseControl/atkctl/vxe-ctl docs; OpenMouse AGPL facts only, no code copied)",
  features: { dpi: "implemented", polling: "implemented", battery: "implemented", lighting: "partial", remap: "partial", profiles: "partial" },
  encodeSetDpi: (dpi) => encodeAtkDpiStage(0, dpi),
  encodeSetPollingRate: encodeAtkPolling,
  encodeSetLighting: (r, g, b) => encodeAtkStageColor(0, r, g, b),
  encodeBatteryQuery: encodeAtkBatteryQuery,
  decodeBattery: decodeAtkBattery,
};
