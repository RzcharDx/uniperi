import { spawn } from "node:child_process";
import { enumerateHidDevices, hidDiagnostics, windowsTransport } from "./core/hid";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { configPath } from "./core/profile-store";
import { DEMO_DEVICES } from "./core/demo";
import { adapterStatuses, applyViaAdapter } from "./core/adapters";
import { ProfileStore } from "./core/profile-store";
import { PROTOCOLS, protocolForBrand } from "./core/protocols/index";
import { planApply, ApplySession } from "./core/apply";
import { defaultTransport } from "./core/transport";
import { defaultSettings } from "./core/types";
import { searchCatalog, catalogStats } from "./core/catalog";
// Frontend assets are embedded so the compiled single-file executable
// (UniPeri.exe) is self-contained: no src/ or dist/ needed at runtime.
// dist/app.js is produced by `bun run build` before compiling.
// @ts-ignore - Bun text import
import indexHtml from "./web/index.html" with { type: "text" };
// @ts-ignore - Bun text import of the built frontend bundle
import appJs from "../dist/app.js" with { type: "text" };

const store = new ProfileStore();
export function logPath(): string { return join(dirname(configPath()), "uniperi.log"); }
function log(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try { mkdirSync(dirname(logPath()), { recursive: true }); appendFileSync(logPath(), line + "\n"); } catch { /* log is best-effort */ }
}
let pendingSession: ApplySession | null = null;
const lastApplied = new Map<string, any>();
const port = Number(process.env.PORT ?? 17654);

function devices() {
  const real = enumerateHidDevices();
  return store.get().demoMode ? [...real, ...DEMO_DEVICES] : real;
}

function startServer(preferredPort: number) {
  for (let p = preferredPort; p < preferredPort + 20; p++) {
    try {
      return Bun.serve({
        port: p,
        hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/api/state") {
      const devs = devices(); return Response.json({ config: store.get(), devices: devs, realDeviceCount: devs.filter((d) => d.source === "hid").length, platform: process.platform, adapters: adapterStatuses(), protocols: PROTOCOLS.map((p) => ({ id: p.id, brand: p.brand, status: p.status, reference: p.reference, features: p.features })), catalog: catalogStats() });
    }
    if (url.pathname === "/api/catalog") {
      return Response.json({ entries: searchCatalog(url.searchParams.get("q") ?? "", url.searchParams.get("brand") ?? "", url.searchParams.get("kind") ?? "") });
    }
    if (url.pathname === "/api/diagnostics") {
      const diag = hidDiagnostics();
      log(`diagnostics: platform=${diag.platform} ok=${diag.ok} interfaces=${diag.interfaces.length} matched=${diag.matchedDevices} error=${diag.error ?? ""}`);
      return Response.json({ ...diag, logPath: logPath() });
    }
    if (url.pathname === "/api/apply/confirm" && req.method === "POST") {
      pendingSession?.confirm(); pendingSession = null;
      return Response.json({ ok: true, message: "已确认，设置保留。" });
    }
    if (url.pathname === "/api/config" && req.method === "POST") {
      return Response.json(store.save(await req.json()));
    }
    if (url.pathname === "/api/apply" && req.method === "POST") {
      const { deviceId } = await req.json();
      const device = devices().find((d) => d.id === deviceId);
      if (!device) return Response.json({ ok: false, message: "设备不存在" }, { status: 404 });
      const profile = store.get().profiles.find((p) => p.id === store.get().activeProfileId);
      const settings = profile?.deviceSettings[device.id] ?? defaultSettings(device.kind);
      const plan = planApply(device, settings);
      if (device.source === "demo") return Response.json({ ok: true, message: `演示设备：已生成 ${plan.reports.length} 条${device.brand}协议报文（${plan.reports.map((r) => r.feature).join("/") || "无"}），演示模式不写入真实硬件${plan.skipped.length ? "；跳过：" + plan.skipped.join("、") : ""}。` });
      const transport = process.platform === "win32" ? windowsTransport() : defaultTransport();
      const ref = transport.enumerate().find((d) => d.vid === device.vid && d.pid === device.pid);
      if (!ref) { log(`apply: no transport ref for ${device.brand} ${device.model}`); return Response.json(applyViaAdapter(device.adapterId)); }
      try {
        const backup = lastApplied.get(device.id) ?? settings;
        const session = new ApplySession(transport);
        const result = session.apply(device, ref, settings, backup);
        log(`apply ${device.brand} ${device.model}: ok=${result.ok} written=${result.written} verified=${result.verified} ${result.reportHex.join(" | ")}`);
        if (result.ok) { pendingSession = session; lastApplied.set(device.id, structuredClone(settings)); }
        return Response.json({ ...result, needsConfirm: result.ok, undoWindowMs: 15000 });
      } catch (e) {
        log(`apply failed ${device.brand} ${device.model}: ${(e as Error).message}`);
        return Response.json({ ok: false, message: `写入失败：${(e as Error).message}。设置已保存在本地。` });
      }
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(indexHtml as unknown as string, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (url.pathname === "/app.js") {
      return new Response(appJs as unknown as string, { headers: { "content-type": "text/javascript; charset=utf-8" } });
    }
    return new Response("not found", { status: 404 });
        },
      });
    } catch (e) {
      if (p === preferredPort + 19) throw e;
      // port busy (e.g. UniPeri already running) -> try the next one
    }
  }
  throw new Error("no free port");
}

const server = startServer(port);
const url = `http://127.0.0.1:${server.port}`;
log(`UniPeri 已启动：${url} 平台=${process.platform} 演示模式=${store.get().demoMode ? "开" : "关"} 真实设备=${enumerateHidDevices().length}`);
console.log("关闭这个窗口（或按 Ctrl+C）即可退出 UniPeri。");

if (!process.env.UNIPERI_NO_OPEN && process.env.UNIPERI_NO_BROWSER !== "1") {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    console.log(`无法自动打开浏览器，请手动访问 ${url}`);
  }
}
