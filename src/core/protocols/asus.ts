import type { BrandProtocol } from "./types";
/**
 * ASUS ROG/TUF — own implementation from protocol facts:
 * - Mice: libratbag driver-asus/asus.c (MIT) command ids & layouts.
 *   64-byte reports, cmd u16 LE at [0..1]: GET_PROFILE 0x0012,
 *   GET_LED 0x0312, GET_SETTINGS 0x0412, GET_BUTTONS 0x0512,
 *   SET_PROFILE 0x0250, SAVE 0x0350, SET_BUTTON 0x2151,
 *   SET_LED 0x2851, SET_SETTING 0x3151. SET_SETTING params:
 *   [0]=field index (dpi preset i, or dpiCount+0 rate/+1 response/
 *   +2 snapping), [2..3]=value LE; DPI stored (dpi-50)/50.
 *   Polling rates index table [125,250,500,1000,2000,4000,8000]*
 *   (*upper rates on newer models; libratbag ASUS_POLLING_RATES).
 * - Keyboards (Aura): OpenKey asus-rog family (MIT; facts from OpenRGB
 *   AsusAuraKeyboardController GPL): 64-byte reports usage page 0xFF00,
 *   GET_FW [0x12,0x00], effect [0x51,0x2C,mode,0x00,speed,bright,
 *   colorMode,dir,...], save [0x50,0x55], direct [0xC0,0x81,...].
 *   Aura modes: static0 breathing1 cycle2 reactive3 wave4 ripple5.
 */
export const ASUS_POLLING_RATES = [125, 250, 500, 1000, 2000, 4000, 8000];
function asusPacket(cmd: number, params: number[] = []): Uint8Array {
  const r = new Uint8Array(64);
  r[0] = cmd & 0xff; r[1] = (cmd >> 8) & 0xff;
  r.set(params.slice(0, 62), 2);
  return r;
}
export const encodeAsusMouseDpi = (dpi: number, preset = 0) => {
  const v = Math.max(0, Math.round((dpi - 50) / 50));
  return asusPacket(0x3151, [preset, 0, v & 0xff, (v >> 8) & 0xff]);
};
export function decodeAsusMouseDpi(report: Uint8Array, preset = 0): number | null {
  // GET_SETTINGS reply: pad u32, dpi u16 LE each from offset 4 (v2 layout)
  const off = 4 + preset * 2;
  if (report.length < off + 2) return null;
  const raw = report[off] | (report[off + 1] << 8);
  return raw * 50 + 50;
}
export const encodeAsusMousePolling = (hz: number, dpiCount = 4) => {
  const i = ASUS_POLLING_RATES.indexOf(hz);
  return i < 0 ? null : asusPacket(0x3151, [dpiCount, 0, i, 0]);
};
export const encodeAsusMouseLed = (r: number, g: number, b: number, led = 0, mode = 0, brightness = 4) =>
  asusPacket(0x2851, [led, mode, brightness, r, g, b]);
export const encodeAsusSave = () => asusPacket(0x0350);
export const encodeAsusSetProfile = (i: number) => asusPacket(0x0250, [i]);
export const encodeAsusGetSettings = () => asusPacket(0x0412);
export const encodeAsusGetProfile = () => asusPacket(0x0012);
/** Aura keyboard static effect packet (single-packet form). */
export function encodeAuraEffect(mode: number, r: number, g: number, b: number, brightness = 4, speed = 0): Uint8Array {
  const p = new Uint8Array(64);
  // [0x51,0x2C,mode,0x00,speed,bright,colorMode(1=single),dir,0x02,1, r,g,b]
  p.set([0x51, 0x2c, mode, 0x00, speed, brightness, 0x01, 0x00, 0x02, 0x01, r, g, b]);
  return p;
}
export const encodeAuraStatic = (r: number, g: number, b: number) => encodeAuraEffect(0, r, g, b);
export const encodeAuraSave = () => { const p = new Uint8Array(64); p.set([0x50, 0x55]); return p; };
export const encodeAuraGetFw = () => { const p = new Uint8Array(64); p.set([0x12, 0x00]); return p; };
export const asusProtocol: BrandProtocol = {
  id: "asus", brand: "ASUS ROG/TUF 华硕", status: "partial",
  reference: "libratbag ASUS mouse driver (MIT facts) + OpenKey asus-rog Aura family (MIT; OpenRGB facts)",
  features: { dpi: "implemented", polling: "implemented", lighting: "implemented", profiles: "partial", remap: "partial", battery: "partial" },
  encodeSetDpi: (dpi) => encodeAsusMouseDpi(dpi),
  encodeSetPollingRate: (hz) => encodeAsusMousePolling(hz),
  encodeSetLighting: (r, g, b) => encodeAsusMouseLed(r, g, b),
};
