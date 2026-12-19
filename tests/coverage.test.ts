import { describe, expect, test } from "bun:test";
import { CATALOG, catalogStats, searchCatalog, findCatalog } from "../src/core/catalog";
import { capabilitiesFor, protocolForBrand } from "../src/core/protocols/index";
import { encodeAsusMouseDpi, decodeAsusMouseDpi, encodeAsusMousePolling, encodeAuraStatic, encodeAuraSave } from "../src/core/protocols/asus";
import { encodeSinowealthCmd, sinowealthDpiRaw, sinowealthDpiFromRaw, sinowealthRateRaw, sinowealthRateFromRaw } from "../src/core/protocols/sinowealth";
import { wootingRgb565, encodeWootingColors } from "../src/core/protocols/wooting";
import { dareuPacket, encodeDareuPolling, decodeDareuBattery } from "../src/core/protocols/dareu";
import { encodeCompxRequest, encodeCompxDpiStages, decodeCompxDpiStages } from "../src/core/protocols/compx";
import { matchDevice } from "../src/core/device-db";

describe("catalog breadth", () => {
  test("hundreds of entries, mainstream brands present", () => {
    const s = catalogStats();
    expect(s.entries).toBeGreaterThan(4000);
    expect(s.brands).toBeGreaterThan(500);
    for (const b of ["ASUS", "MSI", "Gigabyte", "HyperX", "Cooler Master", "Roccat", "EVGA", "NZXT", "Alienware", "Cherry", "Ducky", "Fnatic", "Mountain", "AOC", "Lenovo", "Pulsar", "Lamzu", "Dareu", "AJAZZ"])
      expect(searchCatalog(b).length, b).toBeGreaterThan(0);
    expect(s.byStatus.implemented + s.byStatus.partial).toBeGreaterThan(200);
  });
  test("catalog lookup by VID/PID (ASUS ROG mouse)", () => {
    const e = findCatalog(0x0b05, 0x1845);
    expect(e?.model).toContain("Gladius");
    expect(matchDevice(0x0b05, 0x1845)?.capabilities).toContain("dpi");
  });
  test("all upstream sources present incl. OpenRGB and VIA index", () => {
    const sources = new Set(CATALOG.map((e) => e.source));
    for (const s of ["perihub", "openkey", "openkey-via", "libratbag", "headsetcontrol",
                     "openmouse", "openmouse-keyboard", "openrgb", "curated"])
      expect(sources.has(s), s).toBe(true);
    // VIA-index-only identity resolves and is implemented (QMK/VIA)
    const via = findCatalog(0x3434, 0x0510);
    expect(via?.model).toContain("C1 Pro");
    expect(via?.status).toBe("implemented");
    // OpenRGB-only mainstream brands are recognized
    expect(searchCatalog("Cooler Master CK530").length).toBeGreaterThan(0);
    expect(searchCatalog("Anne Pro 2").length).toBeGreaterThan(0);
  });
  test("pid=0 never exact-matches; shared PID disambiguated by HID name", () => {
    expect(findCatalog(0x046d, 0)).toBeNull();
    expect(findCatalog(0, 0x8009)).toBeNull();
    expect(findCatalog(0x0c45, 0x8009, "AK820 MAX")?.model).toContain("MAX");
    expect(findCatalog(0x0c45, 0x8009, "AK35i V3 MAX")?.model).toContain("AK35i");
  });
  test("brand-level recognition from full catalog VID", () => {
    const m = matchDevice(0x3282, 0x9999, "Mountain Everest Keyboard");
    expect(m?.brand).toContain("Mountain");
    expect(m?.exact).toBe(false);
    // shared chip VID: generic chip brand, no specific-brand guess
    expect(matchDevice(0x258a, 0x9999, "")?.brand ?? "").toContain("SinoWealth");
  });
});
describe("new protocol families", () => {
  test("ASUS mouse DPI/polling + Aura keyboard bytes", () => {
    const r = encodeAsusMouseDpi(1600);
    expect(r.length).toBe(64);
    expect([r[0], r[1]]).toEqual([0x51, 0x31]); // cmd 0x3151 LE
    expect(r[4] | (r[5] << 8)).toBe(31); // (1600-50)/50
    const resp = new Uint8Array(64); resp[4] = 31;
    expect(decodeAsusMouseDpi(resp)).toBe(1600);
    expect(encodeAsusMousePolling(1000)![4]).toBe(3);
    expect(encodeAsusMousePolling(333)).toBeNull();
    expect([...encodeAuraStatic(255, 0, 0).slice(0, 4)]).toEqual([0x51, 0x2c, 0, 0]);
    expect([...encodeAuraSave().slice(0, 2)]).toEqual([0x50, 0x55]);
  });
  test("SinoWealth cmd + dpi/rate codecs", () => {
    expect([...encodeSinowealthCmd(0x11)]).toEqual([0x05, 0x11, 0, 0, 0, 0]);
    expect(sinowealthDpiFromRaw(sinowealthDpiRaw(1600))).toBe(1600);
    expect(sinowealthRateFromRaw(sinowealthRateRaw(500)!)).toBe(500);
  });
  test("Wooting RGB565 + packet header", () => {
    expect(wootingRgb565(255, 0, 0)).toBe(0xf800);
    const p = encodeWootingColors([[255, 0, 0]]);
    expect([...p.slice(0, 5)]).toEqual([0xd0, 0xda, 11, 0x00, 0xf8]);
  });
  test("Dareu TG header, polling, battery decode", () => {
    const p = dareuPacket(3, 3, [80]);
    expect(p.length).toBe(64);
    expect([p[2], p[3], p[6]]).toEqual([3, 3, 80]);
    expect(encodeDareuPolling(8000)![6]).toBe(1);
    expect(encodeDareuPolling(333)).toBeNull();
    const resp = new Uint8Array(64); resp[0] = 0x02; resp[6] = 66;
    expect(decodeDareuBattery(resp)).toBe(66);
  });
  test("Compx framing + DPI stage roundtrip", () => {
    const p = encodeCompxRequest(1, 2, 3, [9]);
    expect([p[0], p[2], p[3], p[4], p[5], p[6]]).toEqual([0, 1, 1, 2, 3, 9]);
    expect(decodeCompxDpiStages(encodeCompxDpiStages([{ x: 1600, y: 800 }]))).toEqual([{ x: 1600, y: 800 }]);
  });
});
describe("capability hiding rule", () => {
  test("only supported controls per brand/kind", () => {
    expect(capabilitiesFor("MCHOSE 迈从", "keyboard")).toEqual(["battery"]);
    expect(capabilitiesFor("MSI 微星", "mouse")).toEqual([]);
    expect(capabilitiesFor("ASUS ROG/TUF 华硕", "mouse")).toContain("dpi");
    expect(capabilitiesFor("Wooting", "keyboard")).toEqual(["lighting"]);
    expect(capabilitiesFor("Logitech 罗技", "mouse")).not.toContain("remap");
    expect(capabilitiesFor("Keychron", "keyboard")).toContain("remap");
    expect(protocolForBrand("Pulsar")?.id).toBe("compx");
  });
});
