import type { Capability, DeviceKind } from "./types";
import { findCatalog, catalogCapabilities, catalogBrandForVid } from "./catalog";
import { capabilitiesFor } from "./protocols/index";

/**
 * Seed database of USB Vendor IDs and well-known Product IDs.
 * VID assignments are public (usb.org). Model PIDs are best-effort seeds
 * from public device lists; entries marked `verified: false` are
 * placeholders to be confirmed against real hardware captures.
 * Unknown PIDs still match by brand via VID.
 */
export interface BrandEntry {
  vid: number;
  brand: string;
  adapterId: string; // preferred upstream adapter for this brand
}

export interface ModelEntry {
  vid: number;
  pid: number;
  model: string;
  kind: DeviceKind;
  capabilities: Capability[];
  verified: boolean;
}

export const BRANDS: BrandEntry[] = [
  { vid: 0x046d, brand: "Logitech 罗技", adapterId: "perihub" },
  { vid: 0x1532, brand: "Razer 雷蛇", adapterId: "perihub" },
  { vid: 0x1038, brand: "SteelSeries 赛睿", adapterId: "perihub" },
  { vid: 0x1b1c, brand: "Corsair 海盗船", adapterId: "perihub" },
  { vid: 0x373b, brand: "ATK", adapterId: "openmouse" },
  { vid: 0x36b0, brand: "MCHOSE 迈从", adapterId: "openmouse" },
  { vid: 0x1a2c, brand: "China Resource Semico (generic 国产外设)", adapterId: "openmouse" },
  { vid: 0x25a7, brand: "Areson (generic 国产外设)", adapterId: "openmouse" },
  { vid: 0x3434, brand: "Keychron (VIA/QMK)", adapterId: "openmouse" },
  { vid: 0x31e3, brand: "Wooting", adapterId: "openmouse" },
  { vid: 0x03f0, brand: "HyperX 耳机", adapterId: "headsetcontrol" },
  { vid: 0x0951, brand: "HyperX 耳机", adapterId: "headsetcontrol" },
  { vid: 0x3554, brand: "VXE/ATK (Compx)", adapterId: "openmouse" },
  { vid: 0x3837, brand: "MCHOSE 迈从 (Realtek)", adapterId: "openmouse" },
  { vid: 0x2023, brand: "MCHOSE 迈从 (A5 一代)", adapterId: "openmouse" },
  { vid: 0x258a, brand: "SinoWealth 芯片外设 (Glorious/红龙等)", adapterId: "openmouse" },
  { vid: 0x04d9, brand: "Holtek 芯片外设 (国产)", adapterId: "openmouse" },
  { vid: 0x320f, brand: "EVision / 国产磁轴键盘", adapterId: "openmouse" },
  { vid: 0x0b05, brand: "ASUS ROG/TUF 华硕", adapterId: "perihub" },
  { vid: 0x1462, brand: "MSI 微星", adapterId: "openrgb" },
  { vid: 0x1458, brand: "Gigabyte AORUS 技嘉", adapterId: "openrgb" },
  { vid: 0x2516, brand: "Cooler Master 酷冷至尊", adapterId: "perihub" },
  { vid: 0x1e7d, brand: "Roccat/Turtle Beach", adapterId: "perihub" },
  { vid: 0x3842, brand: "EVGA", adapterId: "perihub" },
  { vid: 0x1e71, brand: "NZXT", adapterId: "openrgb" },
  { vid: 0x187c, brand: "Alienware", adapterId: "openkey" },
  { vid: 0x046a, brand: "Cherry", adapterId: "openkey" },
  { vid: 0x17ef, brand: "Lenovo Legion 联想", adapterId: "headsetcontrol" },
  { vid: 0x3710, brand: "Pulsar", adapterId: "openmouse" },
  { vid: 0x260d, brand: "Dareu 达尔优", adapterId: "openkey" },
  { vid: 0x0c45, brand: "AJAZZ 黑爵", adapterId: "openkey" },
];

const MOUSE_CAPS: Capability[] = ["dpi", "polling", "remap", "lighting", "battery", "profiles"];
const KB_CAPS: Capability[] = ["polling", "remap", "lighting", "battery", "profiles"];
const HEADSET_CAPS: Capability[] = ["eq", "sidetone", "lighting", "battery"];

export const MODELS: ModelEntry[] = [
  // Logitech
  { vid: 0x046d, pid: 0xc08b, model: "G502 HERO", kind: "mouse", capabilities: MOUSE_CAPS, verified: true },
  { vid: 0x046d, pid: 0xc094, model: "G Pro X Superlight (接收器)", kind: "mouse", capabilities: MOUSE_CAPS, verified: true },
  { vid: 0x046d, pid: 0xc339, model: "G915", kind: "keyboard", capabilities: KB_CAPS, verified: false },
  { vid: 0x046d, pid: 0x0aba, model: "G Pro X 耳机", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  // Razer
  { vid: 0x1532, pid: 0x00b6, model: "DeathAdder V3 Pro", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1532, pid: 0x00c0, model: "Viper V3 Pro", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1532, pid: 0x0287, model: "BlackWidow V4", kind: "keyboard", capabilities: KB_CAPS, verified: false },
  { vid: 0x1532, pid: 0x0528, model: "BlackShark V2 Pro", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  // SteelSeries
  { vid: 0x1038, pid: 0x161c, model: "Apex Pro", kind: "keyboard", capabilities: KB_CAPS, verified: false },
  { vid: 0x1038, pid: 0x184c, model: "Rival 3", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1038, pid: 0x12e5, model: "Arctis Nova Pro", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  // Corsair
  { vid: 0x1b1c, pid: 0x1b49, model: "K70 RGB", kind: "keyboard", capabilities: KB_CAPS, verified: false },
  { vid: 0x1b1c, pid: 0x1b2e, model: "M65 RGB", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1b1c, pid: 0x1b65, model: "Virtuoso RGB", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  // ATK / MCHOSE — PIDs vary by batch; seeds only, confirm on hardware.
  { vid: 0x373b, pid: 0x1114, model: "ATK F1 / X1 系列 (seed)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x36b0, pid: 0x3001, model: "MCHOSE A7 / G3 系列 (seed)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  // Expanded seeds from upstream device lists (facts; verified=false)
  { vid: 0x046d, pid: 0xc08c, model: "G502 LIGHTSPEED", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x046d, pid: 0xc095, model: "G Pro X Superlight 2 (接收器)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x046d, pid: 0xc548, model: "Lightspeed 接收器", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x046d, pid: 0x0af7, model: "G PRO X 2 LIGHTSPEED 耳机", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  { vid: 0x1532, pid: 0x00b7, model: "DeathAdder V3 Pro (无线)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1532, pid: 0x028a, model: "Huntsman V3 Pro", kind: "keyboard", capabilities: KB_CAPS, verified: false },
  { vid: 0x1038, pid: 0x1870, model: "Rival 3 Gen 2", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1038, pid: 0x1824, model: "Rival 3", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x1038, pid: 0x12ad, model: "Arctis 7", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  { vid: 0x1038, pid: 0x2202, model: "Arctis Nova 7", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  { vid: 0x1038, pid: 0x1644, model: "Apex Pro TKL Wireless Gen 3", kind: "keyboard", capabilities: KB_CAPS, verified: false },
  { vid: 0x1b1c, pid: 0x0a64, model: "Virtuoso XT", kind: "headset", capabilities: HEADSET_CAPS, verified: false },
  { vid: 0x373b, pid: 0x11d9, model: "ATK X1 Ultimate 8K 接收器", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x2023, pid: 0xf019, model: "MCHOSE A5 Pro Max (一代, 有线)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x2023, pid: 0xf013, model: "MCHOSE A5 Pro (一代, 接收器)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x3837, pid: 0x100c, model: "MCHOSE A5 V2 Ultra (接收器)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
  { vid: 0x3837, pid: 0x1001, model: "MCHOSE K7 Ultra (接收器)", kind: "mouse", capabilities: MOUSE_CAPS, verified: false },
];

export interface MatchResult {
  brand: string;
  model: string;
  kind: DeviceKind;
  capabilities: Capability[];
  adapterId: string | null;
  exact: boolean;
}

export function matchDevice(vid: number, pid: number, hidName = ""): MatchResult | null {
  const brand = BRANDS.find((b) => b.vid === vid);
  const cat = findCatalog(vid, pid, hidName);
  if (!brand && !cat) {
    // Full-catalog brand-level recognition: VID known from upstream lists
    // even when this exact PID is not (only when the brand is unambiguous;
    // shared chip VIDs like 258a/0c45 stay unknown rather than guessing).
    const catalogBrand = catalogBrandForVid(vid);
    if (!catalogBrand) return null;
    const name = hidName.toLowerCase();
    const kind: DeviceKind =
      /keyboard|kbd|key/.test(name) ? "keyboard"
      : /headset|audio|sound/.test(name) ? "headset"
      : /mouse|receiver|wireless/.test(name) ? "mouse"
      : "unknown";
    return {
      brand: catalogBrand,
      model: hidName || `未知型号 (${hex(vid)}:${hex(pid)})`,
      kind,
      capabilities: capabilitiesFor(`${catalogBrand} ${hidName}`, kind),
      adapterId: null,
      exact: false,
    };
  }
  const brandName = brand?.brand ?? cat!.brand;
  const model = MODELS.find((m) => m.vid === vid && m.pid === pid);
  if (model) {
    return {
      brand: brandName, model: model.model, kind: model.kind,
      capabilities: capabilitiesFor(`${brandName} ${model.model}`, model.kind), adapterId: brand?.adapterId ?? null, exact: true,
    };
  }
  if (cat) {
    const caps = capabilitiesFor(`${cat.brand} ${cat.model}`, cat.kind);
    return {
      brand: brandName, model: cat.model, kind: cat.kind,
      capabilities: caps.length ? caps : catalogCapabilities(cat),
      adapterId: brand?.adapterId ?? null, exact: true,
    };
  }
  if (!brand) return null;
  // Brand known, model unknown: guess kind from the HID product string.
  const name = hidName.toLowerCase();
  const kind: DeviceKind =
    /keyboard|kbd|key/.test(name) ? "keyboard"
    : /headset|audio|sound/.test(name) ? "headset"
    : /mouse|receiver|wireless/.test(name) ? "mouse"
    : "unknown";
  return {
    brand: brand.brand,
    model: hidName || `未知型号 (${hex(vid)}:${hex(pid)})`,
    kind,
    capabilities: capabilitiesFor(`${brand.brand} ${hidName}`, kind),
    adapterId: brand.adapterId,
    exact: false,
  };
}

export function hex(n: number): string {
  return n.toString(16).padStart(4, "0");
}
