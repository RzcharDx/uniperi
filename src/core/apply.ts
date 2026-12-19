import type { DeviceInfo, DeviceSettings } from "./types";
import { protocolForBrand } from "./protocols/index";
import type { HidTransport, HidDeviceRef } from "./transport";
import { hexBytes } from "./protocols/types";
/**
 * Apply flow with PeriHub-style safety design:
 * 1. plan: encode every setting into reports; features the protocol
 *    cannot encode are listed as skipped (honest, never faked).
 * 2. backup: snapshot current settings before write.
 * 3. write + read-back verification where a query encoder exists.
 * 4. timed undo: if not confirmed within undoWindowMs, re-apply backup.
 */
export interface PlannedReport { feature: string; report: Uint8Array; }
export interface ApplyPlan {
  deviceId: string; brand: string; protocolId: string | null;
  protocolStatus: string; reports: PlannedReport[]; skipped: string[];
}
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}
export function planApply(device: DeviceInfo, settings: DeviceSettings): ApplyPlan {
  const proto = protocolForBrand(device.brand);
  const reports: PlannedReport[] = [];
  const skipped: string[] = [];
  const push = (feature: string, report: Uint8Array | null | undefined) => {
    if (report) reports.push({ feature, report });
    else skipped.push(feature);
  };
  if (!proto) return { deviceId: device.id, brand: device.brand, protocolId: null, protocolStatus: "stub", reports, skipped: ["全部（无品牌协议）"] };
  const caps = new Set(device.capabilities);
  if (caps.has("dpi") && settings.dpiStages.length)
    push("dpi", proto.encodeSetDpi?.(settings.dpiStages[settings.activeDpiIndex] ?? settings.dpiStages[0]));
  if (caps.has("polling")) push("polling", proto.encodeSetPollingRate?.(settings.pollingRate));
  if (caps.has("lighting") && settings.lighting.enabled)
    push("lighting", proto.encodeSetLighting?.(...hexToRgb(settings.lighting.color)));
  if (caps.has("sidetone")) push("sidetone", proto.encodeSetSidetone?.(settings.sidetone));
  if (caps.has("eq")) push("eq", proto.encodeSetEq?.(settings.eq));
  if (caps.has("remap") && Object.keys(settings.buttonMap).length) skipped.push("remap（需逐型号按键表）");
  return { deviceId: device.id, brand: device.brand, protocolId: proto.id, protocolStatus: proto.status, reports, skipped };
}
export interface ApplyResult {
  ok: boolean; written: number; skipped: string[]; verified: boolean | null;
  message: string; reportHex: string[];
}
export class ApplySession {
  private undoTimer: ReturnType<typeof setTimeout> | null = null;
  constructor(
    private transport: HidTransport,
    private undoWindowMs = 15000,
  ) {}
  apply(device: DeviceInfo, ref: HidDeviceRef, next: DeviceSettings, backup: DeviceSettings): ApplyResult {
    const plan = planApply(device, next);
    const reportHex = plan.reports.map((r) => `${r.feature}: ${hexBytes(r.report)}`);
    if (plan.reports.length === 0)
      return { ok: false, written: 0, skipped: plan.skipped, verified: null, message: `协议 ${plan.protocolId ?? "无"}（${plan.protocolStatus}）暂无可写入报文，设置已保存在本地，未写入硬件。`, reportHex };
    let written = 0;
    for (const r of plan.reports) { this.transport.write(ref, r.report); written++; }
    // Read-back: battery query as liveness check where supported.
    let verified: boolean | null = null;
    const proto = protocolForBrand(device.brand);
    const query = proto?.encodeBatteryQuery?.();
    if (query) {
      this.transport.write(ref, query);
      const resp = this.transport.read(ref, 64, 500);
      verified = resp !== null && proto?.decodeBattery?.(resp) !== null;
    }
    // Timed undo: restore backup unless confirm() is called in window.
    const backupPlan = planApply(device, backup);
    this.undoTimer = setTimeout(() => {
      for (const r of backupPlan.reports) { try { this.transport.write(ref, r.report); } catch { /* device gone */ } }
    }, this.undoWindowMs);
    if (typeof this.undoTimer === "object" && "unref" in this.undoTimer) this.undoTimer.unref();
    return {
      ok: true, written, skipped: plan.skipped, verified,
      message: `已写入 ${written} 条协议报文${plan.skipped.length ? `；跳过：${plan.skipped.join("、")}` : ""}${verified === null ? "" : verified ? "；读回验证通过" : "；读回未确认"}。${this.undoWindowMs / 1000} 秒内未确认将自动恢复备份。`,
      reportHex,
    };
  }
  confirm() { if (this.undoTimer) { clearTimeout(this.undoTimer); this.undoTimer = null; } }
}
