import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Adapter architecture.
 *
 * UniPeri's own code is MIT. Upstream projects keep their own licenses
 * (PeriHub MIT, OpenMouse AGPL-3.0, HeadsetControl GPL, OpenRGB GPL-2.0),
 * so UniPeri NEVER vendors or copies their code. Instead each upstream
 * tool, if the user installs it, is driven as an external process via its
 * documented CLI / IPC surface — the same way a user would run it by hand.
 * This keeps license boundaries clean and lets each upstream evolve alone.
 */
export interface AdapterDef {
  id: string;
  name: string;
  license: string;
  url: string;
  role: string;
  /** Executable names to look for on PATH / common install dirs. */
  binaries: string[];
  /** Documented CLI probe, e.g. `--version`. */
  probeArgs: string[];
}

export const ADAPTERS: AdapterDef[] = [
  {
    id: "perihub",
    name: "PeriHub",
    license: "MIT",
    url: "https://github.com/hex-dump/perihub",
    role: "罗技 / 雷蛇 / 赛睿 / 海盗船 鼠标键盘：DPI、改键、宏、灯光、板载配置",
    binaries: ["perihub", "PeriHub"],
    probeArgs: ["--version"],
  },
  {
    id: "openmouse",
    name: "OpenMouse",
    license: "AGPL-3.0（外部进程调用，不并入代码）",
    url: "https://openmouse.app",
    role: "ATK、迈从等国产电竞鼠标及磁轴键盘配置",
    binaries: ["openmouse-desktop", "openmouse"],
    probeArgs: ["--version"],
  },
  {
    id: "headsetcontrol",
    name: "HeadsetControl",
    license: "GPL（外部进程调用，不并入代码）",
    url: "https://github.com/Sapd/HeadsetControl",
    role: "各品牌耳机：侧音、电量、EQ、灯光",
    binaries: ["headsetcontrol"],
    probeArgs: ["--version"],
  },
  {
    id: "openrgb",
    name: "OpenRGB",
    license: "GPL-2.0（外部进程调用，不并入代码）",
    url: "https://openrgb.org",
    role: "跨品牌 RGB 灯光统一控制（主板/内存/外设）",
    binaries: ["openrgb", "OpenRGB"],
    probeArgs: ["--version"],
  },
];

export interface AdapterStatus extends AdapterDef {
  installed: boolean;
  path: string | null;
}

function findBinary(names: string[]): string | null {
  const dirs = (process.env.PATH ?? "").split(":").filter(Boolean);
  const extra = [
    join(homedir(), ".local/bin"),
    "/usr/local/bin",
    "C:\\Program Files\\PeriHub",
    "C:\\Program Files\\OpenRGB",
  ];
  for (const dir of [...dirs, ...extra]) {
    for (const name of names) {
      for (const candidate of [join(dir, name), join(dir, name + ".exe")]) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

export function adapterStatuses(): AdapterStatus[] {
  return ADAPTERS.map((a) => {
    const path = findBinary(a.binaries);
    return { ...a, installed: path !== null, path };
  });
}

/**
 * Apply settings to a real device through its adapter.
 * Honest stub: protocol writes are owned by upstream adapters; until a
 * given adapter exposes a stable CLI/IPC for writes, UniPeri persists the
 * settings locally and reports that the hardware write is pending.
 */
export function applyViaAdapter(adapterId: string | null): { ok: boolean; message: string } {
  if (!adapterId) return { ok: false, message: "该设备暂无适配器，设置已保存在本地配置。" };
  const status = adapterStatuses().find((a) => a.id === adapterId);
  if (!status?.installed) {
    return { ok: false, message: `未检测到 ${status?.name ?? adapterId}，设置已保存在本地；安装该适配器后可写入设备。` };
  }
  return { ok: false, message: `${status.name} 已安装；其写入 CLI/IPC 尚未稳定，设置已保存在本地，未写入硬件。` };
}
