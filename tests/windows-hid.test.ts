import { describe, expect, test } from "bun:test";
import {
  WIN_STRUCT, hidInterfaceGuidBytes, parseVidPidFromPath, pathHash,
  interfaceScore, groupInterfaces, fitReport, shapeDiagnostics,
  type WinHidInterface,
} from "../src/core/windows-hid";
import { devicesFromInterfaces } from "../src/core/hid";
import { findCatalog } from "../src/core/catalog";

const iface = (over: Partial<WinHidInterface>): WinHidInterface => ({
  path: "\\\\?\\hid#vid_046d&pid_c08b&mi_01#7&abc&0&0000#{4d1e55b2-f16f-11cf-88cb-001111000030}",
  vid: 0x046d, pid: 0xc08b, version: 0x0111, product: "G502 HERO",
  manufacturer: "Logitech", usagePage: 0xff00, usage: 0x0001,
  inputReportLength: 20, outputReportLength: 20, featureReportLength: 0,
  openError: null, ...over,
});

describe("windows hid pure helpers", () => {
  test("GUID_DEVINTERFACE_HID bytes", () => {
    expect([...hidInterfaceGuidBytes()]).toEqual(
      [0xb2, 0x55, 0x1e, 0x4d, 0x6f, 0xf1, 0xcf, 0x11, 0x88, 0xcb, 0x00, 0x11, 0x11, 0x00, 0x00, 0x30]);
  });
  test("struct sizes/offsets x64", () => {
    expect(WIN_STRUCT.SP_DEVICE_INTERFACE_DATA_SIZE).toBe(32);
    expect(WIN_STRUCT.SP_DETAIL_CBSIZE_X64).toBe(8);
    expect(WIN_STRUCT.HIDD_ATTRIBUTES_SIZE).toBe(12);
    expect(WIN_STRUCT.HIDP_CAPS_SIZE).toBe(64);
    expect(WIN_STRUCT.OVERLAPPED_EVENT_OFFSET).toBe(24);
  });
  test("parse VID/PID from device paths", () => {
    expect(parseVidPidFromPath("\\\\?\\HID#VID_1532&PID_00B6&MI_00#x")).toEqual({ vid: 0x1532, pid: 0x00b6 });
    expect(parseVidPidFromPath("\\\\?\\HID#{00001124-0000-1000-8000-00805f9b34fb}_VID&0002046d_PID&b00c#x"))
      .toEqual({ vid: 0x046d, pid: 0xb00c });
    expect(parseVidPidFromPath("nonsense")).toBeNull();
  });
  test("path hash stable, case-insensitive", () => {
    expect(pathHash("\\\\?\\HID#VID_046D")).toBe(pathHash("\\\\?\\hid#vid_046d"));
    expect(pathHash("a")).toHaveLength(12);
  });
  test("vendor collection outranks boot collection", () => {
    const vendor = iface({});
    const boot = iface({ usagePage: 0x01, usage: 0x02, featureReportLength: 0, outputReportLength: 0 });
    expect(interfaceScore(vendor)).toBeGreaterThan(interfaceScore(boot));
    const groups = groupInterfaces([boot, vendor]);
    expect(groups.get("1133:49291")![0]).toBe(vendor);
  });
  test("fitReport pads and prefixes report id", () => {
    expect([...fitReport(new Uint8Array([1, 2, 3]), 4)]).toEqual([0, 1, 2, 3]);
    expect([...fitReport(new Uint8Array([9, 1, 2, 3]), 4)]).toEqual([9, 1, 2, 3]);
    expect([...fitReport(new Uint8Array([9, 1]), 5)]).toEqual([9, 1, 0, 0, 0]);
    expect(fitReport(new Uint8Array(90), 91)).toHaveLength(91);
  });
  test("diagnostics shaping with mocked enumeration", () => {
    const d = shapeDiagnostics("win32", [iface({})], [{ stage: "x", code: 5, message: "denied" }]);
    expect(d.ok).toBe(true);
    expect(d.interfaces[0].pathHash).toHaveLength(12);
    expect(d.errors[0].code).toBe(5);
    const bad = shapeDiagnostics("win32", [], [], "FFI failed");
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain("FFI");
  });
});

describe("enumerated interfaces -> GUI devices (catalog matching)", () => {
  test("known Logitech mouse matched once across collections", () => {
    const devices = devicesFromInterfaces([
      iface({ usagePage: 0x01, usage: 0x02 }),
      iface({}),
    ]);
    expect(devices).toHaveLength(1);
    expect(devices[0].brand).toContain("Logitech");
    expect(devices[0].source).toBe("hid");
    expect(devices[0].capabilities).toContain("dpi");
  });
  test("unknown brand filtered out, catalog brand kept", () => {
    const devices = devicesFromInterfaces([
      iface({ vid: 0x1234, pid: 0x5678, product: "Mystery" }),
      iface({ vid: 0x1532, pid: 0x00b6, product: "DeathAdder V3 Pro" }),
    ]);
    expect(devices).toHaveLength(1);
    expect(devices[0].brand).toContain("Razer");
  });
  test("catalog lookup covers enumerated VID/PID", () => {
    expect(findCatalog(0x046d, 0xc08b)).not.toBeNull();
  });
});

describe("simulated Windows enumeration (mock SetupAPI/HidD records)", () => {
  const rec = (vid: number, pid: number, product: string, usagePage = 0xff00, usage = 1): WinHidInterface => ({
    path: `\\\\?\\hid#vid_${vid.toString(16).padStart(4, "0")}&pid_${pid.toString(16).padStart(4, "0")}&mi_01#7&x#{4d1e55b2-f16f-11cf-88cb-001111000030}`,
    vid, pid, version: 0x0100, product, manufacturer: "", usagePage, usage,
    inputReportLength: 64, outputReportLength: 64, featureReportLength: 64, openError: null,
  });
  const devices = devicesFromInterfaces([
    rec(0x046d, 0xc08b, "G502 HERO"), rec(0x046d, 0xc08b, "G502 HERO", 0x01, 0x02),
    rec(0x1532, 0x00b6, "DeathAdder V3 Pro"),
    rec(0x373b, 0x1114, "ATK F1"),
    rec(0x0b05, 0x19f3, "ROG Gladius III"), rec(0x0b05, 0x19f3, "ROG Gladius III", 0x01, 0x02),
    rec(0x1038, 0x12e5, "Arctis Nova Pro"),
    rec(0x36b0, 0x3001, "MCHOSE A7"),
    rec(0x1462, 0x7c92, "MSI Clutch"),
    rec(0x1234, 0x9999, "Unknown Gadget"),
  ]);
  const byBrand = (s: string) => devices.find((d) => d.brand.includes(s))!;

  test("all known-brand devices recognized, unknown filtered", () => {
    expect(devices).toHaveLength(7);
    expect(devices.every((d) => d.source === "hid")).toBe(true);
  });
  test("Logitech/Razer/ATK mice show dpi+polling+lighting", () => {
    for (const b of ["Logitech", "Razer", "ATK"]) {
      const d = byBrand(b);
      expect(d.kind).toBe("mouse");
      expect(d.capabilities).toContain("dpi");
      expect(d.capabilities).toContain("polling");
      expect(d.capabilities).toContain("lighting");
      expect(d.capabilities).not.toContain("eq");
      expect(d.capabilities).not.toContain("sidetone");
    }
  });
  test("ROG kind inferred from boot collection, controls shown", () => {
    const d = byBrand("ASUS");
    expect(d.kind).toBe("mouse");
    expect(d.capabilities).toContain("dpi");
  });
  test("Arctis headset shows sidetone+battery only", () => {
    const d = byBrand("SteelSeries");
    expect(d.kind).toBe("headset");
    expect(d.capabilities).toContain("sidetone");
    expect(d.capabilities).not.toContain("dpi");
    expect(d.capabilities).not.toContain("polling");
  });
  test("unsupported controls hidden: MCHOSE battery-only, MSI none", () => {
    expect(byBrand("MCHOSE").capabilities).toEqual(["battery"]);
    expect(byBrand("MSI").capabilities).toEqual([]);
  });
});
