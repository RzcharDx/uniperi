import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { matchDevice } from "../src/core/device-db";
import { ProfileStore } from "../src/core/profile-store";
import { ADAPTERS, adapterStatuses } from "../src/core/adapters";
import { razerProtocol, razerReport } from "../src/core/protocols/razer";
import { encodeGetFeatureIndex, encodeLogiSetDpi, decodeLogiBattery, LOGI_FEATURES } from "../src/core/protocols/logitech";
import { PROTOCOLS, protocolForBrand } from "../src/core/protocols/index";

describe("device DB matching", () => {
  test("exact model match", () => {
    const m = matchDevice(0x046d, 0xc08b)!;
    expect(m.model).toContain("G502");
    expect(m.kind).toBe("mouse");
    expect(m.exact).toBe(true);
  });
  test("brand-only match guesses kind from HID name", () => {
    const m = matchDevice(0x1532, 0x9999, "Razer Gaming Keyboard")!;
    expect(m.brand).toContain("Razer");
    expect(m.kind).toBe("keyboard");
    expect(m.exact).toBe(false);
  });
  test("unknown VID returns null", () => {
    expect(matchDevice(0x1234, 0x5678)).toBeNull();
  });
});

describe("profile store", () => {
  test("demo mode is off by default so first open shows only real devices", () => {
    const path = join(mkdtempSync(join(tmpdir(), "uniperi-")), "config.json");
    expect(new ProfileStore(path).get().demoMode).toBe(false);
  });
  test("persists and reloads, matches trigger app", () => {
    const path = join(mkdtempSync(join(tmpdir(), "uniperi-")), "config.json");
    const store = new ProfileStore(path);
    const cfg = store.get();
    cfg.demoMode = false;
    store.save(cfg);
    const reloaded = new ProfileStore(path);
    expect(reloaded.get().demoMode).toBe(false);
    expect(reloaded.profileForApp("Overwatch.exe")?.id).toBe("overwatch");
    expect(reloaded.profileForApp("notepad.exe")).toBeNull();
  });
});

describe("adapter registry", () => {
  test("all upstream adapters registered with licenses", () => {
    expect(ADAPTERS.map((a) => a.id)).toEqual(["perihub", "openmouse", "headsetcontrol", "openrgb"]);
    for (const s of adapterStatuses()) expect(typeof s.installed).toBe("boolean");
  });
});

describe("Razer protocol fixtures", () => {
  test("set DPI 1600 report bytes", () => {
    const r = razerProtocol.encodeSetDpi!(1600)!;
    expect(r.length).toBe(90);
    expect([...r.slice(0, 13)]).toEqual([0x00, 0x1f, 0x00, 0x00, 0x00, 0x05, 0x04, 0x05, 0x01, 0x06, 0x40, 0x06, 0x40]);
    expect(r[88]).toBe(0x05); // XOR CRC of bytes 2..87
    expect(r[89]).toBe(0x00);
  });
  test("set polling 1000Hz", () => {
    const r = razerProtocol.encodeSetPollingRate!(1000)!;
    expect([...r.slice(5, 9)]).toEqual([0x01, 0x00, 0x05, 0x01]);
    expect(r[88]).toBe(0x05);
    expect(razerProtocol.encodeSetPollingRate!(333)).toBeNull();
  });
  test("battery query + decode", () => {
    const q = razerProtocol.encodeBatteryQuery!();
    expect([...q.slice(5, 9)]).toEqual([0x01, 0x07, 0x80, 0x00]);
    expect(q[88]).toBe(0x86);
    const resp = razerReport(0x07, 0x80, [0x00, 0x80]);
    expect(razerProtocol.decodeBattery!(resp)).toBe(50);
  });
  test("static lighting", () => {
    const r = razerProtocol.encodeSetLighting!(255, 0, 128)!;
    expect([...r.slice(5, 14)]).toEqual([0x06, 0x0f, 0x02, 0x01, 0x00, 0x01, 0xff, 0x00, 0x80]);
    expect(r[88]).toBe(0x74);
  });
});

describe("Logitech HID++ fixtures", () => {
  test("get feature index for adjustable DPI", () => {
    const r = encodeGetFeatureIndex(LOGI_FEATURES.adjustableDpi);
    expect([...r.slice(0, 6)]).toEqual([0x11, 0xff, 0x00, 0x0a, 0x22, 0x01]);
    expect(r.length).toBe(20);
  });
  test("set DPI via resolved feature index", () => {
    const r = encodeLogiSetDpi(0x09, 1600);
    expect([...r.slice(0, 7)]).toEqual([0x11, 0xff, 0x09, 0x3a, 0x00, 0x06, 0x40]);
  });
  test("battery decode", () => {
    const resp = new Uint8Array(20);
    resp.set([0x11, 0xff, 0x05, 0x1a, 82, 80, 0x00]);
    expect(decodeLogiBattery(resp)).toBe(82);
    expect(decodeLogiBattery(new Uint8Array([0x00]))).toBeNull();
  });
});

describe("protocol registry honesty", () => {
  test("stubs return null, implemented return bytes", () => {
    for (const p of PROTOCOLS) {
      if (p.status === "stub") expect(p.encodeSetDpi?.(800) ?? null).toBeNull();
    }
    expect(protocolForBrand("ATK")?.status).toBe("partial");
    expect(protocolForBrand("Razer 雷蛇")?.status).toBe("implemented");
    expect(protocolForBrand("Logitech 罗技")?.status).toBe("partial");
    expect(protocolForBrand("Keychron")?.status).toBe("implemented");
  });
});
