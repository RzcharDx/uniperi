import { razerProtocol } from "./razer";
import { logitechProtocol } from "./logitech";
import { atkProtocol } from "./atk";
import { mchoseProtocol } from "./mchose";
import { steelseriesProtocol } from "./steelseries";
import { corsairProtocol } from "./corsair";
import { headsetProtocol } from "./headset";
import { viaProtocol } from "./via";
import { asusProtocol } from "./asus";
import { sinowealthProtocol } from "./sinowealth";
import { wootingProtocol } from "./wooting";
import { dareuProtocol } from "./dareu";
import { compxProtocol } from "./compx";
import type { BrandProtocol } from "./types";
import type { Capability, DeviceKind } from "../types";
export const PROTOCOLS: BrandProtocol[] = [
  logitechProtocol, razerProtocol, atkProtocol, mchoseProtocol,
  steelseriesProtocol, corsairProtocol, headsetProtocol, viaProtocol,
  asusProtocol, sinowealthProtocol, wootingProtocol, dareuProtocol, compxProtocol,
];
export function protocolForBrand(brand: string): BrandProtocol | null {
  const b = brand.toLowerCase();
  if (b.includes("logitech") || b.includes("罗技")) return logitechProtocol;
  if (b.includes("razer") || b.includes("雷蛇")) return razerProtocol;
  if (b.includes("atk") || b.includes("vxe")) return atkProtocol;
  if (b.includes("mchose") || b.includes("迈从")) return mchoseProtocol;
  if (b.includes("steelseries") || b.includes("赛睿")) return b.includes("arctis") ? headsetProtocol : steelseriesProtocol;
  if (b.includes("corsair") || b.includes("海盗船")) return corsairProtocol;
  if (b.includes("asus") || b.includes("rog") || b.includes("tuf") || b.includes("华硕")) return asusProtocol;
  if (b.includes("wooting")) return wootingProtocol;
  if (b.includes("dareu") || b.includes("达尔优")) return dareuProtocol;
  if (b.includes("glorious") || b.includes("redragon") || b.includes("红龙") || b.includes("sinowealth")) return sinowealthProtocol;
  if (["wlmouse", "lamzu", "pulsar", "vgn", "attack shark", "compx"].some((k) => b.includes(k))) return compxProtocol;
  if (b.includes("via") || b.includes("qmk") || b.includes("keychron")) return viaProtocol;
  if (b.includes("hyperx") || b.includes("耳机") || b.includes("arctis")) return headsetProtocol;
  return null;
}
/**
 * UI capability rule (user decision 2026-12-18): only show controls
 * the protocol actually supports. A feature is shown iff its status
 * is implemented, or partial with a working encoder. Stub/absent
 * features are hidden entirely — no greyed-out placeholders.
 */
const ENCODER: Record<string, (p: BrandProtocol) => unknown> = {
  dpi: (p) => p.encodeSetDpi?.(1600),
  polling: (p) => p.encodeSetPollingRate?.(1000),
  lighting: (p) => p.encodeSetLighting?.(255, 0, 0),
  battery: (p) => p.encodeBatteryQuery?.(),
  sidetone: (p) => p.encodeSetSidetone?.(50),
  eq: (p) => p.encodeSetEq?.([0, 0, 0, 0, 0]),
};
export function capabilitiesFor(brand: string, kind: DeviceKind): Capability[] {
  const proto = protocolForBrand(brand);
  if (!proto) return [];
  const caps: Capability[] = [];
  for (const [feature, status] of Object.entries(proto.features)) {
    if (status === "stub") continue;
    if (feature === "remap" || feature === "keymap") {
      if (status === "implemented" && kind === "keyboard" && !caps.includes("remap")) caps.push("remap");
      continue;
    }
    if (feature === "profiles" || feature === "actuation" || feature === "chatmix") continue;
    const enc = ENCODER[feature];
    if (status === "implemented" || (enc && enc(proto))) caps.push(feature as Capability);
  }
  return caps.filter((c) =>
    kind === "mouse" ? ["dpi", "polling", "lighting", "battery"].includes(c)
    : kind === "keyboard" ? ["polling", "lighting", "battery", "remap"].includes(c)
    : kind === "headset" ? ["eq", "sidetone", "lighting", "battery"].includes(c)
    : c === "battery");
}
export type { BrandProtocol, ProtocolStatus } from "./types";
