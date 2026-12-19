import type { BrandProtocol } from "./types";
/**
 * VIA/QMK standard keyboard protocol — own implementation from the
 * public VIA command set (QMK via.h facts; GPL, no code copied).
 * 32-byte raw HID reports (usage page 0xFF60, usage 0x61), no report id:
 * [cmd, params...]. Commands: 0x01 protocol version, 0x02/0x03 keyboard
 * value, 0x04/0x05 dynamic keymap get/set keycode (layer,row,col,
 * keycode BE16), 0x06 keymap reset, 0x07/0x08 custom (lighting) set/get
 * (channel, valueId, data...), 0x09 custom save, 0x0c-0x10 macros,
 * 0x11 layer count, 0x12/0x13 keymap buffer get/set.
 * Lighting channels: 1 backlight, 2 rgblight, 3 rgb matrix;
 * value ids: 1 brightness, 2 effect, 3 speed, 4 color (hue,sat).
 */
export const VIA_CMD = {
  protocolVersion: 0x01, getKeyboardValue: 0x02, setKeyboardValue: 0x03,
  getKeycode: 0x04, setKeycode: 0x05, keymapReset: 0x06,
  customSet: 0x07, customGet: 0x08, customSave: 0x09,
  macroCount: 0x0c, macroBufferSize: 0x0d, macroGetBuffer: 0x0e,
  macroSetBuffer: 0x0f, macroReset: 0x10, layerCount: 0x11,
  keymapGetBuffer: 0x12, keymapSetBuffer: 0x13,
} as const;
export function viaReport(bytes: number[]): Uint8Array {
  const r = new Uint8Array(32);
  r.set(bytes.slice(0, 32));
  return r;
}
export const encodeViaProtocolVersion = () => viaReport([VIA_CMD.protocolVersion]);
export function decodeViaProtocolVersion(report: Uint8Array): number | null {
  if (report.length < 3 || report[0] !== VIA_CMD.protocolVersion) return null;
  return (report[1] << 8) | report[2];
}
export const encodeViaGetKeycode = (layer: number, row: number, col: number) =>
  viaReport([VIA_CMD.getKeycode, layer, row, col]);
export const encodeViaSetKeycode = (layer: number, row: number, col: number, keycode: number) =>
  viaReport([VIA_CMD.setKeycode, layer, row, col, (keycode >> 8) & 0xff, keycode & 0xff]);
export function decodeViaKeycode(report: Uint8Array): number | null {
  if (report.length < 6) return null;
  return (report[4] << 8) | report[5];
}
export const encodeViaLayerCount = () => viaReport([VIA_CMD.layerCount]);
export const encodeViaKeymapBuffer = (offset: number, size: number, write = false, data: number[] = []) =>
  viaReport([write ? VIA_CMD.keymapSetBuffer : VIA_CMD.keymapGetBuffer,
    (offset >> 8) & 0xff, offset & 0xff, Math.min(size, 28), ...data]);
export const VIA_CHANNEL = { custom: 0, backlight: 1, rgblight: 2, rgbMatrix: 3 } as const;
export const VIA_LIGHT = { brightness: 1, effect: 2, speed: 3, color: 4 } as const;
export const encodeViaLightingSet = (channel: number, valueId: number, data: number[]) =>
  viaReport([VIA_CMD.customSet, channel, valueId, ...data]);
export const encodeViaLightingGet = (channel: number, valueId: number) =>
  viaReport([VIA_CMD.customGet, channel, valueId]);
export const encodeViaLightingSave = () => viaReport([VIA_CMD.customSave]);
/** RGB -> HSV hue/sat bytes (0..255) as VIA color value expects. */
export function rgbToViaHueSat(r: number, g: number, b: number): [number, number] {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [Math.round((h / 360) * 255), Math.round(s * 255)];
}
export const viaProtocol: BrandProtocol = {
  id: "via-qmk", brand: "VIA/QMK 键盘（Keychron 等）", status: "implemented",
  reference: "Public VIA command set / QMK via.h facts (GPL, no code copied); OpenKey (MIT)",
  features: { keymap: "implemented", remap: "implemented", lighting: "implemented", profiles: "implemented", polling: "stub", battery: "stub" },
  encodeSetLighting: (r, g, b) => {
    const [h, s] = rgbToViaHueSat(r, g, b);
    return encodeViaLightingSet(VIA_CHANNEL.rgbMatrix, VIA_LIGHT.color, [h, s]);
  },
};
