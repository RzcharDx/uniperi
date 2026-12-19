import type { BrandProtocol } from "./types";
/**
 * Wooting keyboards — lighting via public Wooting RGB SDK protocol
 * facts (OpenKey wooting family, MIT). Config collection usage page
 * 0x1337 (v2) / 0xFF55 (v3). Colour packet header [0xD0|0xD1,0xDA,
 * cmd,...], colours packed RGB565: ((r&0xF8)<<8)|((g&0xFC)<<3)|
 * ((b&0xF8)>>3), u16 LE per LED. Actuation/rapid-trigger/analog
 * settings are NOT in the public SDK — not implemented, not shown.
 */
export const wootingRgb565 = (r: number, g: number, b: number) =>
  ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | ((b & 0xf8) >> 3);
export function encodeWootingColors(colors: [number, number, number][], v3 = false): Uint8Array {
  const out = new Uint8Array(3 + colors.length * 2);
  out.set([v3 ? 0xd1 : 0xd0, 0xda, 11]); // RAW_COLORS command (SDK layout)
  colors.forEach(([r, g, b], i) => {
    const v = wootingRgb565(r, g, b);
    out[3 + i * 2] = v & 0xff; out[4 + i * 2] = (v >> 8) & 0xff;
  });
  return out;
}
export const encodeWootingStatic = (r: number, g: number, b: number, leds = 96) =>
  encodeWootingColors(Array.from({ length: leds }, () => [r, g, b] as [number, number, number]));
export const wootingProtocol: BrandProtocol = {
  id: "wooting", brand: "Wooting", status: "partial",
  reference: "Wooting RGB SDK public protocol facts via OpenKey wooting family (MIT)",
  features: { lighting: "implemented", actuation: "stub", remap: "stub", polling: "stub" },
  encodeSetLighting: (r, g, b) => encodeWootingStatic(r, g, b),
};
