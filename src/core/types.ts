export type DeviceKind = "mouse" | "keyboard" | "headset" | "unknown";
export type Connection = "wired" | "wireless-2.4g" | "bluetooth" | "unknown";

export interface DeviceInfo {
  id: string;
  brand: string;
  model: string;
  kind: DeviceKind;
  vid: number;
  pid: number;
  connection: Connection;
  battery: number | null; // 0-100, null = unknown / wired
  source: "hid" | "demo" | "adapter";
  adapterId: string | null;
  capabilities: Capability[];
}

export type Capability =
  | "dpi" | "polling" | "remap" | "lighting" | "eq" | "sidetone" | "battery" | "profiles";

export interface DeviceSettings {
  dpiStages: number[];
  activeDpiIndex: number;
  pollingRate: number;
  buttonMap: Record<string, string>;
  lighting: { enabled: boolean; color: string; effect: string; brightness: number };
  eq: number[]; // 5-band, -12..12 dB
  sidetone: number; // 0..100
}

export interface Profile {
  id: string;
  name: string;
  /** Process / window title pattern that triggers this profile, e.g. "Overwatch.exe" */
  triggerApp: string;
  deviceSettings: Record<string, DeviceSettings>;
}

export interface AppConfig {
  demoMode: boolean;
  startMinimizedToTray: boolean;
  autoSwitchProfiles: boolean;
  language: "zh-CN" | "en";
  activeProfileId: string;
  profiles: Profile[];
}

export function defaultSettings(kind: DeviceKind): DeviceSettings {
  return {
    dpiStages: kind === "mouse" ? [400, 800, 1600, 3200] : [],
    activeDpiIndex: 1,
    pollingRate: 1000,
    buttonMap: {},
    lighting: { enabled: true, color: "#7c5cff", effect: "static", brightness: 80 },
    eq: [0, 0, 0, 0, 0],
    sidetone: 30,
  };
}

export function defaultConfig(): AppConfig {
  return {
    // Off by default: first open should show only the user's real local
    // peripherals. Demo devices can be turned on in Settings.
    demoMode: false,
    startMinimizedToTray: true,
    autoSwitchProfiles: true,
    language: "zh-CN",
    activeProfileId: "default",
    profiles: [
      { id: "default", name: "默认", triggerApp: "", deviceSettings: {} },
      { id: "overwatch", name: "守望先锋", triggerApp: "Overwatch.exe", deviceSettings: {} },
      { id: "desktop", name: "桌面办公", triggerApp: "", deviceSettings: {} },
    ],
  };
}
