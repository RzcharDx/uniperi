import { CATALOG_DATA } from "./catalog-data";
import type { Capability, DeviceKind } from "./types";

/**
 * Device catalog expanded from upstream supported-device lists
 * (see catalog-data.ts header for sources/licenses). Status is
 * UniPeri's honest level: implemented = protocol family encoder in
 * this repo; partial = some features; catalog-only = recognized,
 * no documented protocol encoder yet (UI shows info only).
 */
export type CatalogStatus = "implemented" | "partial" | "catalog-only";
export interface CatalogEntry {
  brand: string; model: string; vid: number; pid: number;
  kind: DeviceKind; family: string; source: string; status: CatalogStatus;
}
const FAMILY_STATUS: Record<string, CatalogStatus> = {
  razer: "implemented", via: "implemented", qmk: "implemented", "qmk-via": "implemented",
  logitech: "partial", "logitech-onboard": "partial", hidpp20: "partial", "logitech-hidpp": "partial",
  atk: "partial", compx: "partial", mchose: "partial", steelseries: "partial", apex: "partial",
  corsair: "partial", headset: "partial", asus: "partial", "asus-rog": "partial",
  sinowealth: "partial", glorious: "partial", wooting: "partial", "dareu-tg": "partial",
  pulsar: "partial", lamzu: "partial", vgn: "partial", wlmouse: "partial",
  lightspeed: "partial", unifying: "partial", bolt: "partial", hidpp: "partial",
  dareu: "partial", attackshark: "partial",
};
export function familyStatus(family: string): CatalogStatus {
  const f = family.toLowerCase();
  for (const [k, v] of Object.entries(FAMILY_STATUS)) if (f.includes(k)) return v;
  return "catalog-only";
}
const seen = new Set<string>();
export const CATALOG: CatalogEntry[] = [];
for (const [brand, model, vid, pid, kind, family, source] of CATALOG_DATA) {
  const key = `${vid}:${pid}:${model.toLowerCase()}`;
  if (seen.has(key)) continue;
  seen.add(key);
  CATALOG.push({
    brand, model, vid, pid,
    kind: (["mouse", "keyboard", "headset"].includes(kind) ? kind : "unknown") as DeviceKind,
    family, source, status: familyStatus(family),
  });
}
export function catalogStats() {
  const brands = new Set(CATALOG.map((e) => e.brand.toLowerCase()));
  const byStatus = { implemented: 0, partial: 0, "catalog-only": 0 } as Record<CatalogStatus, number>;
  for (const e of CATALOG) byStatus[e.status]++;
  return { entries: CATALOG.length, brands: brands.size, byStatus };
}
export function searchCatalog(q = "", brand = "", kind = "", limit = 60): CatalogEntry[] {
  const needle = q.trim().toLowerCase();
  return CATALOG.filter((e) =>
    (!needle || `${e.brand} ${e.model} ${e.family}`.toLowerCase().includes(needle)) &&
    (!brand || e.brand.toLowerCase() === brand.toLowerCase()) &&
    (!kind || e.kind === kind),
  ).slice(0, limit);
}
export function catalogBrands(): string[] {
  return [...new Set(CATALOG.map((e) => e.brand))].sort((a, b) => a.localeCompare(b));
}
const byId = new Map<string, CatalogEntry[]>();
const byVid = new Map<number, CatalogEntry[]>();
for (const e of CATALOG) {
  if (e.pid !== 0) {
    const k = `${e.vid}:${e.pid}`;
    byId.set(k, [...(byId.get(k) ?? []), e]);
  }
  if (e.vid !== 0) byVid.set(e.vid, [...(byVid.get(e.vid) ?? []), e]);
}
const SOURCE_RANK: Record<string, number> = {
  perihub: 0, openkey: 1, headsetcontrol: 2, libratbag: 3,
  openmouse: 4, "openmouse-keyboard": 5, "openkey-via": 6, openrgb: 7, curated: 8,
};
/**
 * Exact VID/PID lookup over the full catalog. pid=0 rows are brand-level
 * and never exact-match. Several models can share one identity (shared
 * receivers, OEM boards); hidName (USB product string) breaks the tie,
 * then source priority, preferring named models over generic ones.
 */
export function findCatalog(vid: number, pid: number, hidName = ""): CatalogEntry | null {
  if (pid === 0 || vid === 0) return null;
  const candidates = byId.get(`${vid}:${pid}`) ?? [];
  if (!candidates.length) return null;
  const tokens = new Set(hidName.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 2));
  const score = (e: CatalogEntry) => {
    let s = -(SOURCE_RANK[e.source] ?? 9);
    if (/型号未公开|Web-driver board|EVision keyboard|no USB/.test(e.model)) s -= 20;
    if (e.status === "implemented") s += 2;
    else if (e.status === "partial") s += 1;
    if (tokens.size) {
      const words = new Set(`${e.brand} ${e.model}`.toLowerCase().split(/[^a-z0-9]+/));
      for (const tok of tokens) if (words.has(tok)) s += 10;
    }
    return s;
  };
  return [...candidates].sort((a, b) => score(b) - score(a))[0];
}
/** Brand for a VID when every catalog row with that VID agrees on it. */
export function catalogBrandForVid(vid: number): string | null {
  if (vid === 0) return null;
  const rows = byVid.get(vid) ?? [];
  const brands = new Set(rows.map((e) => e.brand.toLowerCase()));
  return brands.size === 1 ? rows[0].brand : null;
}
/** Capabilities a catalog entry may show in UI (empty = info only). */
export function catalogCapabilities(e: CatalogEntry): Capability[] {
  if (e.status === "catalog-only") return [];
  const f = e.family.toLowerCase();
  if (f.includes("mchose")) return ["battery"];
  if (f.includes("headset")) return ["battery", "sidetone"];
  if (f.includes("wooting") || f.includes("asus-rog")) return ["lighting"];
  if (f.includes("via") || f.includes("qmk")) return ["remap", "lighting"];
  if (e.kind === "mouse") return ["dpi", "polling", "lighting", "battery"];
  if (e.kind === "keyboard") return ["polling", "lighting", "battery"];
  if (e.kind === "headset") return ["battery", "sidetone"];
  return [];
}
