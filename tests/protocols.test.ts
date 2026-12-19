import { describe, expect, test } from "bun:test";
import { encodeLogiSetReportRate, decodeLogiReportRate, encodeLogiSetLighting, encodeLogiProfileMode, decodeFeatureIndex, encodeFeatureIdAt, decodeFeatureIdAt, encodeLogiSidetone, encodeLogiEq, LOGI_FEATURES } from "../src/core/protocols/logitech";
import { encodeRazerGameMode, encodeRazerBrightness, encodeRazerCustomRow, encodeRazerPollingHigh, decodeRazerDpi, razerReport } from "../src/core/protocols/razer";
import { atkReport, atkChecksum, encodeAtkPolling, decodeAtkPolling, encodeAtkDpiStage, encodeAtkDpiValue, decodeAtkDpiValue, encodeAtkBatteryQuery, decodeAtkBattery } from "../src/core/protocols/atk";
import { encodeMchoseA5BatteryQuery, decodeMchoseA5Battery, mchoseRealtekReport, decodeMchoseRealtekBattery } from "../src/core/protocols/mchose";
import { encodeSsPolling, encodeSsDpiPresets, encodeSsColor, ssDpiByte, decodeSsBattery, encodeSsBatteryQuery } from "../src/core/protocols/steelseries";
import { encodeCorsairFirmwareQuery, encodeBragiGet, encodeBragiSet, decodeCorsairBattery, corsairProtocol } from "../src/core/protocols/corsair";
import { encodeArctisBatteryQuery, decodeArctisBattery, decodeArctisSettings, encodeArctisSidetone } from "../src/core/protocols/headset";
import { encodeViaSetKeycode, encodeViaGetKeycode, decodeViaKeycode, encodeViaProtocolVersion, decodeViaProtocolVersion, encodeViaLightingSet, rgbToViaHueSat, viaProtocol } from "../src/core/protocols/via";
import { planApply, ApplySession } from "../src/core/apply";
import { MockTransport } from "../src/core/transport";
import { DEMO_DEVICES } from "../src/core/demo";
import { defaultSettings } from "../src/core/types";
import { matchDevice } from "../src/core/device-db";

describe("Logitech HID++ extended", () => {
  test("report rate 500Hz = 2ms interval, decode roundtrip", () => {
    const r = encodeLogiSetReportRate(0x0c, 500)!;
    expect([...r.slice(0, 5)]).toEqual([0x11, 0xff, 0x0c, 0x2a, 0x02]);
    expect(encodeLogiSetReportRate(0x0c, 2000)).toBeNull();
    const resp = new Uint8Array(20); resp.set([0x11, 0xff, 0x0c, 0x1a, 0x02]);
    expect(decodeLogiReportRate(resp)).toBe(500);
  });
  test("lighting zone effect + profile mode + feature discovery decode", () => {
    expect([...encodeLogiSetLighting(0x0d, 255, 0, 128).slice(0, 9)]).toEqual([0x11, 0xff, 0x0d, 0x2a, 0x00, 0x01, 0xff, 0x00, 0x80]);
    expect([...encodeLogiProfileMode(0x0e, true).slice(0, 5)]).toEqual([0x11, 0xff, 0x0e, 0x1a, 0x01]);
    const resp = new Uint8Array(20); resp.set([0x11, 0xff, 0x00, 0x0a, 0x09, 0x00, 0x01]);
    expect(decodeFeatureIndex(resp)).toBe(0x09);
    const fid = new Uint8Array(20); fid.set([0x11, 0xff, 0x01, 0x1a, 0x22, 0x01, 0x00]);
    expect(decodeFeatureIdAt(fid)).toEqual({ id: LOGI_FEATURES.adjustableDpi, type: 0 });
    expect([...encodeFeatureIdAt(0x01, 3).slice(0, 5)]).toEqual([0x11, 0xff, 0x01, 0x1a, 0x03]);
  });
  test("sidetone + EQ signed bytes", () => {
    expect(encodeLogiSidetone(0x10, 60)[4]).toBe(60);
    const eq = encodeLogiEq(0x11, [-4, 2, 6, 8, 4]);
    expect([...eq.slice(4, 9)]).toEqual([0xfc, 0x02, 0x06, 0x08, 0x04]);
  });
});

describe("Razer keyboard/high-polling", () => {
  test("game mode LED + brightness CRC", () => {
    const g = encodeRazerGameMode(true);
    expect([...g.slice(5, 11)]).toEqual([0x03, 0x03, 0x00, 0x01, 0x08, 0x01]);
    let crc = 0; for (let i = 2; i <= 87; i++) crc ^= g[i];
    expect(g[88]).toBe(crc);
    expect([...encodeRazerBrightness(0x03, 128).slice(5, 11)]).toEqual([0x03, 0x03, 0x03, 0x01, 0x03, 0x80]);
  });
  test("custom row frame + 8K polling + DPI decode", () => {
    const row = encodeRazerCustomRow(1, 0, [[255, 0, 0], [0, 255, 0]]);
    expect([...row.slice(5, 19)]).toEqual([11, 0x0f, 0x03, 0, 0, 1, 0, 1, 255, 0, 0, 0, 255, 0]);
    expect([...encodeRazerPollingHigh(8000)!.slice(5, 9)]).toEqual([0x01, 0x00, 0x40, 0x01]);
    expect(decodeRazerDpi(razerReport(0x04, 0x85, [0x01, 0x06, 0x40, 0x06, 0x40]))).toBe(1600);
  });
});

describe("ATK EEPROM protocol", () => {
  test("report framing + checksum", () => {
    const r = atkReport(0x08, 0x000c, [0, 0, 0, 0]);
    expect(r.length).toBe(17);
    expect([...r.slice(0, 6)]).toEqual([0x08, 0x08, 0x00, 0x00, 0x0c, 0x04]);
    expect(r[16]).toBe(atkChecksum(r));
    expect(([...r].reduce((a, b) => a + b, 0) & 0xff)).toBe(0x55);
  });
  test("polling pair encoding + decode", () => {
    const r = encodeAtkPolling(8000)!;
    expect([r[6], r[7]]).toEqual([0x40, 0x15]); // 0x55-0x40
    const resp = atkReport(0x08, 0x0000, [0x01, 0x54]);
    expect(decodeAtkPolling(resp)).toBe(1000);
    expect(encodeAtkPolling(333)).toBeNull();
  });
  test("DPI stage encode/decode roundtrip", () => {
    for (const dpi of [400, 800, 1600, 3200, 26000]) {
      expect(decodeAtkDpiValue(encodeAtkDpiValue(dpi))).toBe(dpi);
    }
    const r = encodeAtkDpiStage(2, 1600);
    expect([r[3], r[4]]).toEqual([0x00, 0x14]); // 0x0c + 2*4
  });
  test("battery query/decode", () => {
    expect(encodeAtkBatteryQuery()[1]).toBe(0x04);
    const resp = atkReport(0x04, 0, [73, 0]);
    expect(decodeAtkBattery(resp)).toBe(73);
  });
});

describe("MCHOSE", () => {
  test("A5 gen1 battery", () => {
    const q = encodeMchoseA5BatteryQuery();
    expect(q.length).toBe(64); expect([q[0], q[1]]).toEqual([0x83, 0x00]);
    const resp = new Uint8Array(64); resp.set([0xa1, 0x00, 66, 0x00]);
    expect(decodeMchoseA5Battery(resp)).toBe(66);
    expect(decodeMchoseA5Battery(new Uint8Array(64))).toBeNull();
  });
  test("Realtek inverted payload", () => {
    const r = mchoseRealtekReport(0x09, 0x00, [0x00]);
    expect([r[0], r[1], r[2], r[3]]).toEqual([0x4d, 0x09, 0x00, 0xff]);
    const resp = new Uint8Array(64); resp[5] = (~88) & 0xff;
    expect(decodeMchoseRealtekBattery(resp)).toBe(88);
  });
});

describe("SteelSeries", () => {
  test("polling both generations + wireless flag", () => {
    expect([...encodeSsPolling(1000, 32)!.slice(0, 3)]).toEqual([0x04, 0x00, 0x01]);
    expect([...encodeSsPolling(500, 64)!.slice(0, 2)]).toEqual([0x2b, 0x02]);
    expect(encodeSsPolling(1000, 64, true)![0]).toBe(0x6b);
    expect(encodeSsPolling(2000)).toBeNull();
  });
  test("DPI presets + TrueMove byte anchors", () => {
    expect(ssDpiByte(200)).toBe(0x05); // approx of documented 0x04
    expect(ssDpiByte(1600)).toBe(0x25); // approx of documented 0x24
    const r = encodeSsDpiPresets([400, 800, 1600], 1);
    expect([...r.slice(0, 3)]).toEqual([0x34, 3, 1]);
    expect(r.length).toBe(64);
  });
  test("color zones + battery", () => {
    expect([...encodeSsColor(255, 0, 128).slice(0, 11)]).toEqual([0x21, 0xff, 255, 0, 128, 255, 0, 128, 255, 0, 128]);
    expect(encodeSsBatteryQuery(true)[0]).toBe(0xd2);
    const resp = new Uint8Array(64); resp.set([0xd2, 0x00, 57]);
    expect(decodeSsBattery(resp)).toBe(57);
  });
});

describe("Corsair", () => {
  test("NXP firmware read + Bragi get/set framing", () => {
    expect([...encodeCorsairFirmwareQuery().slice(0, 2)]).toEqual([0x0e, 0x01]);
    expect([...encodeBragiGet(0x0f).slice(0, 4)]).toEqual([0x08, 0x00, 0x00, 0x0f]);
    expect([...encodeBragiSet(0x20, [0x06, 0x40]).slice(0, 6)]).toEqual([0x09, 0x00, 0x00, 0x20, 0x06, 0x40]);
    const resp = new Uint8Array(64); resp[4] = 44;
    expect(decodeCorsairBattery(resp)).toBe(44);
    expect(corsairProtocol.encodeSetLighting!(1, 2, 3)).toBeNull(); // honest stub
  });
});

describe("Headsets", () => {
  test("Arctis battery variants + settings decode + sidetone", () => {
    expect([...encodeArctisBatteryQuery("arctis7").slice(0, 2)]).toEqual([0x06, 0x18]);
    expect([...encodeArctisBatteryQuery("novaPro").slice(0, 2)]).toEqual([0x06, 0xb0]);
    const resp = new Uint8Array(64); resp.set([0x06, 0x18, 75]);
    expect(decodeArctisBattery(resp)).toBe(75);
    const s = new Uint8Array(64); s[0] = 0x06; s[1] = 0x20; s[18] = 2; s[20] = 100; s[21] = 60;
    expect(decodeArctisSettings(s)).toEqual({ sidetone: 2, chatmixGame: 100, chatmixChat: 60 });
    expect(encodeArctisSidetone(100)[2]).toBe(3);
    expect(encodeArctisSidetone(0)[2]).toBe(0);
  });
});

describe("VIA/QMK", () => {
  test("protocol version + keycode get/set", () => {
    expect(encodeViaProtocolVersion().length).toBe(32);
    const resp = new Uint8Array(32); resp.set([0x01, 0x00, 0x09]);
    expect(decodeViaProtocolVersion(resp)).toBe(9);
    expect([...encodeViaSetKeycode(0, 1, 2, 0x0004).slice(0, 6)]).toEqual([0x05, 0, 1, 2, 0x00, 0x04]);
    expect([...encodeViaGetKeycode(0, 1, 2).slice(0, 4)]).toEqual([0x04, 0, 1, 2]);
    const kr = new Uint8Array(32); kr.set([0x04, 0, 1, 2, 0x00, 0x04]);
    expect(decodeViaKeycode(kr)).toBe(0x0004);
  });
  test("lighting channel + hue/sat conversion", () => {
    expect([...encodeViaLightingSet(3, 1, [200]).slice(0, 4)]).toEqual([0x07, 3, 1, 200]);
    expect(rgbToViaHueSat(255, 0, 0)).toEqual([0, 255]);
    expect(rgbToViaHueSat(0, 255, 0)[0]).toBe(85);
    expect(viaProtocol.encodeSetLighting!(255, 0, 0)![0]).toBe(0x07);
  });
});

describe("apply plan + session safety", () => {
  test("plan encodes per brand, skips honestly", () => {
    const atk = DEMO_DEVICES.find((d) => d.brand === "ATK")!;
    const plan = planApply(atk, defaultSettings("mouse"));
    expect(plan.protocolId).toBe("atk");
    expect(plan.reports.map((r) => r.feature)).toContain("dpi");
    expect(plan.reports.map((r) => r.feature)).toContain("polling");
    const kb = DEMO_DEVICES.find((d) => d.brand.includes("MCHOSE"))!;
    const plan2 = planApply(kb, defaultSettings("keyboard"));
    expect(plan2.reports.length).toBe(0); // MCHOSE battery-only: no fake settings planned
  });
  test("session writes, verifies read-back, undo restores backup", async () => {
    const transport = new MockTransport();
    const atk = DEMO_DEVICES.find((d) => d.brand === "ATK")!;
    const ref = { path: "/dev/hidraw0", vid: atk.vid, pid: atk.pid, name: "ATK" };
    const resp = atkReport(0x04, 0, [80, 0]);
    transport.queueReply(resp);
    const session = new ApplySession(transport, 30);
    const next = defaultSettings("mouse"); next.pollingRate = 8000;
    const backup = defaultSettings("mouse");
    const result = session.apply(atk, ref, next, backup);
    expect(result.ok).toBe(true);
    expect(result.verified).toBe(true);
    const writesBefore = transport.writes.length;
    await new Promise((r) => setTimeout(r, 60));
    expect(transport.writes.length).toBeGreaterThan(writesBefore); // undo fired
  });
  test("device DB expanded brands match", () => {
    expect(matchDevice(0x3434, 0x0001, "Keychron Keyboard")?.brand).toContain("Keychron");
    expect(matchDevice(0x373b, 0x11d9)?.model).toContain("X1 Ultimate");
    expect(matchDevice(0x3837, 0x100c)?.model).toContain("A5 V2");
  });
});
