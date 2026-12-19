import type { BrandProtocol } from "./types";
/**
 * Compx page-command mice (WLMouse, Lamzu receivers; Pulsar/VGN/
 * Attack Shark use related Compx-family layouts per OpenMouse) —
 * own implementation from OpenMouse compx codec facts (AGPL, facts
 * only). 64-byte packets, header [status, ?, target, length, page,
 * command, ...args]; status request 0x00, ok 0xA1. DPI stage payload:
 * [?, count, then per stage x u16 BE, y u16 BE].
 * Per-model page/command ids vary, so generic set encoders stay null
 * until a model's page map is documented; framing/codecs are ready.
 */
export function encodeCompxRequest(target: number, page: number, command: number, args: number[] = []): Uint8Array {
  const p = new Uint8Array(64);
  p[0] = 0x00; p[2] = target; p[3] = args.length; p[4] = page; p[5] = command;
  p.set(args.slice(0, 58), 6);
  return p;
}
export function decodeCompxDpiStages(payload: Uint8Array): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const count = payload[1] ?? 0;
  for (let i = 0; i < count; i++) {
    const o = 2 + i * 4;
    if (o + 3 >= payload.length) break;
    out.push({ x: (payload[o] << 8) | payload[o + 1], y: (payload[o + 2] << 8) | payload[o + 3] });
  }
  return out;
}
export function encodeCompxDpiStages(stages: { x: number; y: number }[]): Uint8Array {
  const p = new Uint8Array(2 + stages.length * 4);
  p[1] = stages.length;
  stages.forEach((s, i) => {
    const o = 2 + i * 4;
    p[o] = (s.x >> 8) & 0xff; p[o + 1] = s.x & 0xff;
    p[o + 2] = (s.y >> 8) & 0xff; p[o + 3] = s.y & 0xff;
  });
  return p;
}
export const compxProtocol: BrandProtocol = {
  id: "compx", brand: "WLMouse/Lamzu/Pulsar/VGN 等 Compx 系鼠标", status: "partial",
  reference: "OpenMouse compx codec facts (AGPL, facts only), own implementation",
  features: { dpi: "partial", polling: "partial", battery: "partial", lighting: "partial" },
  encodeSetDpi: () => null, // per-model page/command map required
  encodeSetPollingRate: () => null,
  encodeSetLighting: () => null,
};
