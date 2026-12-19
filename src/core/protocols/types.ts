/**
 * Per-brand HID protocol modules.
 * Licensing: MIT upstream (PeriHub/OpenKey/libratbag) adaptation with
 * attribution allowed. AGPL/GPL upstream (OpenMouse, HeadsetControl,
 * OpenRGB, OpenRazer, Solaar, ckb-next): NO code copied — protocol facts
 * (report layouts, command ids, byte offsets) reimplemented in own code,
 * sources cited per module. See docs/protocol-notes.md.
 * status: implemented = encode/decode + byte-fixture tests (hardware
 * validation still pending); partial = some features implemented;
 * stub = not documented enough to encode honestly.
 */
export type ProtocolStatus = "implemented" | "partial" | "stub";
export type FeatureId = "dpi" | "polling" | "lighting" | "battery" | "remap" | "profiles" | "eq" | "sidetone" | "chatmix" | "actuation" | "keymap";
export interface BrandProtocol {
  id: string; brand: string; status: ProtocolStatus; reference: string;
  features: Partial<Record<FeatureId, ProtocolStatus>>;
  encodeSetDpi?(dpi: number): Uint8Array | null;
  encodeSetPollingRate?(hz: number): Uint8Array | null;
  encodeSetLighting?(r: number, g: number, b: number): Uint8Array | null;
  encodeBatteryQuery?(): Uint8Array | null;
  decodeBattery?(report: Uint8Array): number | null;
  encodeSetSidetone?(level0to100: number): Uint8Array | null;
  encodeSetEq?(bandsDb: number[]): Uint8Array | null;
}
export const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
export function hexBytes(r: Uint8Array): string {
  return [...r].map((b) => b.toString(16).padStart(2, "0")).join(" ");
}
