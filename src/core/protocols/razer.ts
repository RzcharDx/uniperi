import type { BrandProtocol } from "./types";

/**
 * Razer protocol — reimplemented from protocol facts documented by the
 * OpenRazer project (GPL-2.0; no code copied) and PeriHub (MIT).
 *
 * Report layout (90 bytes, feature report):
 *   [0] status (0x00 = new command)
 *   [1] transaction id
 *   [2..3] remaining packets, big-endian
 *   [4] protocol type (0x00)
 *   [5] data size (number of valid arg bytes)
 *   [6] command class
 *   [7] command id
 *   [8..87] arguments
 *   [88] CRC = XOR of bytes [2..87]
 *   [89] reserved
 */
export function razerReport(
  commandClass: number, commandId: number, args: number[], transactionId = 0x1f,
): Uint8Array {
  const report = new Uint8Array(90);
  report[1] = transactionId;
  report[5] = args.length;
  report[6] = commandClass;
  report[7] = commandId;
  report.set(args.slice(0, 80), 8);
  let crc = 0;
  for (let i = 2; i <= 87; i++) crc ^= report[i];
  report[88] = crc;
  return report;
}

const POLLING_CODES: Record<number, number> = { 1000: 0x01, 500: 0x02, 250: 0x04, 125: 0x08 };

export const razerProtocol: BrandProtocol = {
  id: "razer",
  brand: "Razer 雷蛇",
  status: "implemented",
  reference: "OpenRazer protocol facts (GPL, no code copied); PeriHub (MIT)",
  features: { dpi: "implemented", polling: "implemented", lighting: "implemented", battery: "implemented", remap: "partial", profiles: "stub" },
  // Class 0x04 (DPI), id 0x05 set DPI: [storage=0x01, dpiX BE16, dpiY BE16]
  encodeSetDpi(dpi) {
    return razerReport(0x04, 0x05, [0x01, (dpi >> 8) & 0xff, dpi & 0xff, (dpi >> 8) & 0xff, dpi & 0xff]);
  },
  // Class 0x00 id 0x05 polling (<=1000Hz); id 0x40 for 2K/4K/8K models
  encodeSetPollingRate(hz) {
    const code = POLLING_CODES[hz];
    if (code !== undefined) return razerReport(0x00, 0x05, [code]);
    return encodeRazerPollingHigh(hz);
  },
  // Class 0x0f (extended LED), id 0x02 set effect:
  // [storage=0x01, ledId=0x00 (all), effect=0x01 (static), r, g, b]
  encodeSetLighting(r, g, b) {
    return razerReport(0x0f, 0x02, [0x01, 0x00, 0x01, r, g, b]);
  },
  // Class 0x07 (power), id 0x80 get battery level
  encodeBatteryQuery() {
    return razerReport(0x07, 0x80, [0x00]);
  },
  // Response arg[1] (report byte 9) holds level 0..255
  decodeBattery(report) {
    if (report.length < 10) return null;
    return Math.round((report[9] / 255) * 100);
  },
};

/** Keyboard extensions (OpenRazer facts): standard LED class 0x03 —
 *  id 0x00 set LED state [storage, ledId, state], id 0x03 brightness
 *  [storage, ledId, 0..255]; game LED id 0x08. Extended matrix class
 *  0x0f id 0x03 custom frame row [0,0,row,start,stop,RGB...],
 *  id 0x02 effect (already used for static). Polling 2K/4K/8K codes on
 *  newer mice: class 0x00 id 0x40 set polling (documented on Viper V3
 *  generation; code = 8000/hz). */
export const RAZER_LED = { logo: 0x01, backlight: 0x03, macro: 0x04, game: 0x08 } as const;
export const encodeRazerGameMode = (on: boolean, tid = 0x1f) =>
  razerReport(0x03, 0x00, [0x01, RAZER_LED.game, on ? 0x01 : 0x00], tid);
export const encodeRazerBrightness = (ledId: number, level255: number, tid = 0x1f) =>
  razerReport(0x03, 0x03, [0x01, ledId, Math.max(0, Math.min(255, Math.round(level255)))], tid);
export function encodeRazerCustomRow(row: number, startCol: number, colors: [number, number, number][], tid = 0x1f): Uint8Array {
  const args = [0x00, 0x00, row, startCol, startCol + colors.length - 1];
  for (const [r, g, b] of colors.slice(0, 24)) args.push(r, g, b);
  return razerReport(0x0f, 0x03, args, tid);
}
export const encodeRazerCustomMode = (tid = 0x1f) => razerReport(0x0f, 0x02, [0x00, 0x00, 0x08], tid);
export function encodeRazerPollingHigh(hz: number, tid = 0x1f): Uint8Array | null {
  const code: Record<number, number> = { 1000: 0x08, 2000: 0x04, 4000: 0x02, 8000: 0x01 };
  return code[hz] === undefined ? null : razerReport(0x00, 0x40, [code[hz]], tid);
}
export const encodeRazerGetDpi = (tid = 0x1f) => razerReport(0x04, 0x85, [0x01, 0, 0, 0, 0], tid);
export function decodeRazerDpi(report: Uint8Array): number | null {
  if (report.length < 13) return null;
  const dpi = (report[9] << 8) | report[10];
  return dpi > 0 ? dpi : null;
}
export const encodeRazerChargingQuery = (tid = 0x1f) => razerReport(0x07, 0x84, [0x00], tid);
