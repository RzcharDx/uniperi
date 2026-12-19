import type { DeviceInfo } from "./types";

/** Sample devices so the full GUI is demonstrable without hardware. */
export const DEMO_DEVICES: DeviceInfo[] = [
  {
    id: "demo-gpro", brand: "Logitech 罗技", model: "G Pro X Superlight 2",
    kind: "mouse", vid: 0x046d, pid: 0xc094, connection: "wireless-2.4g",
    battery: 82, source: "demo", adapterId: "perihub",
    capabilities: ["dpi", "polling", "lighting", "battery"],
  },
  {
    id: "demo-atk", brand: "ATK", model: "ATK F1 Ultimate",
    kind: "mouse", vid: 0x373b, pid: 0x1114, connection: "wireless-2.4g",
    battery: 64, source: "demo", adapterId: "openmouse",
    capabilities: ["dpi", "polling", "lighting", "battery"],
  },
  {
    id: "demo-mchose", brand: "MCHOSE 迈从", model: "MCHOSE G75 键盘",
    kind: "keyboard", vid: 0x36b0, pid: 0x3001, connection: "bluetooth",
    battery: 47, source: "demo", adapterId: "openmouse",
    capabilities: ["battery"],
  },
  {
    id: "demo-razer-kb", brand: "Razer 雷蛇", model: "BlackWidow V4 Pro",
    kind: "keyboard", vid: 0x1532, pid: 0x0287, connection: "wired",
    battery: null, source: "demo", adapterId: "perihub",
    capabilities: ["polling", "lighting"],
  },
  {
    id: "demo-arctis", brand: "SteelSeries Arctis 赛睿", model: "Arctis Nova Pro Wireless",
    kind: "headset", vid: 0x1038, pid: 0x12e5, connection: "wireless-2.4g",
    battery: 91, source: "demo", adapterId: "headsetcontrol",
    capabilities: ["sidetone", "battery"],
  },
  {
    id: "demo-asus", brand: "ASUS ROG/TUF 华硕", model: "ROG Gladius III Wireless",
    kind: "mouse", vid: 0x0b05, pid: 0x19f3, connection: "wireless-2.4g",
    battery: 73, source: "demo", adapterId: "perihub",
    capabilities: ["dpi", "polling", "lighting"],
  },
  {
    id: "demo-msi", brand: "MSI 微星", model: "MSI 电竞鼠标（目录收录）",
    kind: "mouse", vid: 0x1462, pid: 0x0000, connection: "wired",
    battery: null, source: "demo", adapterId: "openrgb",
    capabilities: [],
  },
];
