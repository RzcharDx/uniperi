type Any = any;
let state: Any = null;
let view: string = "devices";
let selectedDeviceId: string | null = null;

const $ = (s: string) => document.querySelector(s)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const KIND_LABEL: Record<string, string> = { mouse: "鼠标", keyboard: "键盘", headset: "耳机", unknown: "设备" };
const KIND_ICON: Record<string, string> = { mouse: "🖱", keyboard: "⌨", headset: "🎧", unknown: "🔌" };
const CONN_LABEL: Record<string, string> = { wired: "有线", "wireless-2.4g": "2.4G", bluetooth: "蓝牙", unknown: "未知" };

async function api(path: string, method = "GET", body?: Any) {
  const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}
async function load() { state = await api("/api/state"); render(); }
function toast(msg: string) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3600);
}
function activeProfile() { return state.config.profiles.find((p: Any) => p.id === state.config.activeProfileId) ?? state.config.profiles[0]; }
function settingsFor(device: Any) {
  const p = activeProfile();
  if (!p.deviceSettings[device.id]) {
    p.deviceSettings[device.id] = {
      dpiStages: device.kind === "mouse" ? [400, 800, 1600, 3200] : [], activeDpiIndex: 1,
      pollingRate: 1000, buttonMap: {}, lighting: { enabled: true, color: "#7c5cff", effect: "static", brightness: 80 },
      eq: [0, 0, 0, 0, 0], sidetone: 30,
    };
  }
  return p.deviceSettings[device.id];
}
async function saveConfig(msg = "已保存") {
  state.config = await api("/api/config", "POST", state.config);
  toast(msg);
}

const NAV = [["devices", "设备"], ["profiles", "配置"], ["settings", "设置"]];
function renderNav() {
  $("#nav").innerHTML = NAV.map(([id, label]) =>
    `<button class="${view === id || (id === "devices" && view === "device") ? "active" : ""}" data-nav="${id}">${label}</button>`).join("");
  document.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => { view = (b as HTMLElement).dataset.nav!; render(); }));
}

function deviceRow(d: Any) {
  return `<div class="device" data-device="${d.id}">
    <div class="icon">${KIND_ICON[d.kind]}</div>
    <div class="info">
      <div class="name">${esc(d.model)}${d.source === "demo" ? '<span class="tag">演示</span>' : ""}</div>
      <div class="meta">${esc(d.brand)} · ${KIND_LABEL[d.kind]} · ${CONN_LABEL[d.connection]}</div>
    </div>
    <div class="batt">${d.battery !== null ? `电量 ${d.battery}%` : ""}</div>
    <div class="chev">›</div>
  </div>`;
}

function renderDevices() {
  const p = activeProfile();
  $("#main").innerHTML = `<h1>设备</h1>
  <div class="sub">${state.realDeviceCount ? `已识别 ${state.realDeviceCount} 台真实外设` : "未识别到真实外设"}${state.config.demoMode ? " · 演示模式开" : ""}，点设备进入设置 <button class="btn ghost" id="refreshDevices">刷新</button></div>
  <div class="profile-bar"><span class="lbl">当前配置</span>
    ${state.config.profiles.map((x: Any) => `<span class="chip ${x.id === p.id ? "active" : ""}" data-profile="${x.id}">${esc(x.name)}</span>`).join("")}
  </div>
  <section>${state.devices.map(deviceRow).join("") || '<div class="row"><span class="muted">未检测到外设，可在「设置」中开启演示模式。</span></div>'}</section>
  <h2>支持设备目录</h2>
  <div class="sub">已收录 ${state.catalog?.entries ?? ""} 款 · ${state.catalog?.brands ?? ""} 个品牌，搜型号或品牌</div>
  <section><div class="row"><input type="text" id="catQ" placeholder="如：ROG、ATK、Arctis、黑爵" style="flex:1"></div>
  <div id="catResults"></div></section>`;
  const catInput = document.querySelector("#catQ") as HTMLInputElement;
  const renderCat = async () => {
    const r = await api("/api/catalog?q=" + encodeURIComponent(catInput.value));
    const label: Any = { implemented: "可调", partial: "部分可调", "catalog-only": "仅识别" };
    document.querySelector("#catResults")!.innerHTML = r.entries.map((e: Any) =>
      `<div class="row"><div><span class="name">${esc(e.model)}</span><div class="desc">${esc(e.brand)} · ${KIND_LABEL[e.kind] || e.kind}</div></div><span class="muted">${label[e.status] || ""}</span></div>`).join("")
      || '<div class="row"><span class="muted">没有匹配的设备</span></div>';
  };
  catInput.addEventListener("input", renderCat); renderCat();
  document.querySelector("#refreshDevices")?.addEventListener("click", async () => { await load(); toast("已重新识别外设"); });
  document.querySelectorAll("[data-device]").forEach((c) => c.addEventListener("click", () => {
    selectedDeviceId = (c as HTMLElement).dataset.device!; view = "device"; render();
  }));
  document.querySelectorAll("[data-profile]").forEach((c) => c.addEventListener("click", async () => {
    state.config.activeProfileId = (c as HTMLElement).dataset.profile; await saveConfig("已切换配置"); render();
  }));
}

function renderDevice() {
  const d = state.devices.find((x: Any) => x.id === selectedDeviceId) ?? state.devices[0];
  if (!d) { $("#main").innerHTML = "<h1>无设备</h1>"; return; }
  const s = settingsFor(d);
  const caps = new Set(d.capabilities);
  let html = `<button class="back" id="back">‹ 设备</button>
  <h1>${esc(d.model)}</h1>
  <div class="sub">${esc(d.brand)} · ${KIND_LABEL[d.kind]} · ${CONN_LABEL[d.connection]}${d.battery !== null ? ` · 电量 ${d.battery}%` : ""} · 配置「${esc(activeProfile().name)}」</div>`;

  if (caps.has("dpi")) html += `<h2>DPI</h2><section>
    <div class="chips">${s.dpiStages.map((v: number, i: number) => `<span class="chip ${i === s.activeDpiIndex ? "active" : ""}" data-dpi="${i}">${v}</span>`).join("")}</div>
    <div class="row"><label>当前档位</label><span><input type="range" id="dpiRange" min="100" max="26000" step="50" value="${s.dpiStages[s.activeDpiIndex]}"> <b id="dpiVal">${s.dpiStages[s.activeDpiIndex]}</b></span></div></section>`;

  if (caps.has("polling")) html += `<h2>回报率</h2><section>
    <div class="chips">${[125, 250, 500, 1000, 2000, 4000, 8000].map((v) => `<span class="chip ${v === s.pollingRate ? "active" : ""}" data-poll="${v}">${v} Hz</span>`).join("")}</div></section>`;

  if (caps.has("remap")) {
    const buttons = d.kind === "mouse" ? ["左键", "右键", "中键", "侧键 1", "侧键 2", "DPI 键"] : ["CapsLock", "左 Win", "右 Alt", "Fn", "菜单键"];
    const actions = ["默认", "复制", "粘贴", "撤销", "静音", "截图", "宏：连点", "禁用"];
    html += `<h2>按键</h2><section>${buttons.map((b) =>
      `<div class="row"><label>${b}</label><select data-remap="${b}">${actions.map((a) => `<option ${s.buttonMap[b] === a ? "selected" : ""}>${a}</option>`).join("")}</select></div>`).join("")}</section>`;
  }

  if (caps.has("lighting")) html += `<h2>灯光</h2><section>
    <div class="row"><label>开启</label><input type="checkbox" id="lightOn" ${s.lighting.enabled ? "checked" : ""}></div>
    <div class="row"><label>颜色</label><input type="color" id="lightColor" value="${s.lighting.color}"></div>
    <div class="row"><label>效果</label><select id="lightEffect">${[["static", "常亮"], ["breathing", "呼吸"], ["rainbow", "彩虹"], ["reactive", "按键触发"], ["off", "关闭"]].map(([v, l]) => `<option value="${v}" ${s.lighting.effect === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="row"><label>亮度</label><span><input type="range" id="lightBright" min="0" max="100" value="${s.lighting.brightness}"> <b id="lightBrightVal">${s.lighting.brightness}%</b></span></div></section>`;

  if (caps.has("eq")) html += `<h2>均衡器</h2><section>
    <div class="eq">${["60Hz", "230Hz", "910Hz", "3.6k", "14k"].map((f, i) =>
      `<div class="band"><b>${s.eq[i] > 0 ? "+" : ""}${s.eq[i]}</b><input type="range" data-eq="${i}" min="-12" max="12" step="1" value="${s.eq[i]}"><label>${f}</label></div>`).join("")}</div>
    <div class="chips">${[["flat", "平直"], ["fps", "FPS 脚步"], ["music", "音乐"], ["movie", "影院"]].map(([v, l]) => `<span class="chip" data-eqpreset="${v}">${l}</span>`).join("")}</div></section>`;

  if (caps.has("sidetone")) html += `<h2>侧音</h2><section>
    <div class="row"><label>强度（听到自己的声音）</label><span><input type="range" id="sidetone" min="0" max="100" value="${s.sidetone}"> <b id="sidetoneVal">${s.sidetone}%</b></span></div></section>`;

  const adjustable = ["dpi", "polling", "remap", "lighting", "eq", "sidetone"].some((c) => caps.has(c));
  if (!adjustable) {
    html += `<section>${d.battery !== null ? `<div class="row"><label>电量</label><span>${d.battery}%</span></div>` : ""}
    <div class="row"><label>连接</label><span>${CONN_LABEL[d.connection]}</span></div></section>`;
  } else {
    html += `<div class="apply-bar"><button class="btn" id="apply">应用到设备</button></div>`;
  }
  $("#main").innerHTML = html;

  $("#back").addEventListener("click", () => { view = "devices"; render(); });
  document.querySelectorAll("[data-dpi]").forEach((c) => c.addEventListener("click", () => { s.activeDpiIndex = +(c as HTMLElement).dataset.dpi!; render(); }));
  $("#dpiRange")?.addEventListener("input", (e) => { const v = +(e.target as HTMLInputElement).value; s.dpiStages[s.activeDpiIndex] = v; $("#dpiVal").textContent = String(v); });
  document.querySelectorAll("[data-poll]").forEach((c) => c.addEventListener("click", () => { s.pollingRate = +(c as HTMLElement).dataset.poll!; render(); }));
  document.querySelectorAll("[data-remap]").forEach((sel) => sel.addEventListener("change", () => { s.buttonMap[(sel as HTMLElement).dataset.remap!] = (sel as HTMLSelectElement).value; }));
  $("#lightOn")?.addEventListener("change", (e) => s.lighting.enabled = (e.target as HTMLInputElement).checked);
  $("#lightColor")?.addEventListener("input", (e) => s.lighting.color = (e.target as HTMLInputElement).value);
  $("#lightEffect")?.addEventListener("change", (e) => s.lighting.effect = (e.target as HTMLSelectElement).value);
  $("#lightBright")?.addEventListener("input", (e) => { s.lighting.brightness = +(e.target as HTMLInputElement).value; $("#lightBrightVal").textContent = s.lighting.brightness + "%"; });
  document.querySelectorAll("[data-eq]").forEach((r) => r.addEventListener("input", () => { s.eq[+(r as HTMLElement).dataset.eq!] = +(r as HTMLInputElement).value; render(); }));
  document.querySelectorAll("[data-eqpreset]").forEach((c) => c.addEventListener("click", () => {
    const presets: Record<string, number[]> = { flat: [0, 0, 0, 0, 0], fps: [-4, 2, 6, 8, 4], music: [5, 3, 0, 2, 5], movie: [7, 4, 0, 3, 6] };
    s.eq = presets[(c as HTMLElement).dataset.eqpreset!]; render();
  }));
  $("#sidetone")?.addEventListener("input", (e) => { s.sidetone = +(e.target as HTMLInputElement).value; $("#sidetoneVal").textContent = s.sidetone + "%"; });
  $("#apply")?.addEventListener("click", async () => {
    await saveConfig("设置已保存");
    const r = await api("/api/apply", "POST", { deviceId: d.id });
    toast(r.message);
    if (r.needsConfirm) {
      const bar = document.querySelector(".apply-bar");
      if (bar) bar.innerHTML = `<button class="btn" id="confirmApply">确认保留（15 秒内）</button>`;
      document.querySelector("#confirmApply")?.addEventListener("click", async () => {
        const c = await api("/api/apply/confirm", "POST", {}); toast(c.message); render();
      });
    }
  });
}

function renderProfiles() {
  $("#main").innerHTML = `<h1>配置</h1>
  <div class="sub">一套配置包含全部设备的设置。填了触发程序的，程序到前台时自动切换。</div>
  <section>${state.config.profiles.map((p: Any) => `<div class="row">
    <div><span class="name">${esc(p.name)}</span>${p.id === state.config.activeProfileId ? ' <span class="muted">· 当前</span>' : ""}
    <div class="desc">${p.triggerApp ? esc(p.triggerApp) + " 时自动切换" : "手动切换"} · 已设置 ${Object.keys(p.deviceSettings).length} 台设备</div></div>
    <span>${p.id !== state.config.activeProfileId ? `<button class="btn ghost" data-activate="${p.id}">启用</button>` : ""}
    ${p.id !== "default" ? `<button class="btn ghost" data-delprofile="${p.id}">删除</button>` : ""}</span></div>`).join("")}</section>
  <h2>新建</h2><section><div class="row" style="justify-content:flex-start;flex-wrap:wrap">
    <input type="text" id="newName" placeholder="名称，如：三角洲行动">
    <input type="text" id="newTrigger" placeholder="触发程序，如：DeltaForce.exe">
    <button class="btn" id="addProfile">创建</button></div></section>`;
  document.querySelectorAll("[data-activate]").forEach((b) => b.addEventListener("click", async () => { state.config.activeProfileId = (b as HTMLElement).dataset.activate; await saveConfig("已切换配置"); render(); }));
  document.querySelectorAll("[data-delprofile]").forEach((b) => b.addEventListener("click", async () => { state.config.profiles = state.config.profiles.filter((p: Any) => p.id !== (b as HTMLElement).dataset.delprofile); await saveConfig("已删除"); render(); }));
  $("#addProfile").addEventListener("click", async () => {
    const name = ($("#newName") as HTMLInputElement).value.trim(); if (!name) return toast("先填名称");
    state.config.profiles.push({ id: "p" + Date.now(), name, triggerApp: ($("#newTrigger") as HTMLInputElement).value.trim(), deviceSettings: {} });
    await saveConfig("已创建"); render();
  });
}

function renderSettings() {
  const c = state.config;
  $("#main").innerHTML = `<h1>设置</h1><div class="sub">配置保存在本地，无账号、无遥测。</div>
  <section>
    <div class="row"><div><div class="name">演示模式</div><div class="desc">显示示例设备</div></div><input type="checkbox" id="demoMode" ${c.demoMode ? "checked" : ""}></div>
    <div class="row"><div><div class="name">按游戏自动切换</div><div class="desc">前台程序匹配时切换整套配置</div></div><input type="checkbox" id="autoSwitch" ${c.autoSwitchProfiles ? "checked" : ""}></div>
    <div class="row"><div><div class="name">启动最小化到托盘</div><div class="desc">后台目标占用 &lt; 10 MB</div></div><input type="checkbox" id="tray" ${c.startMinimizedToTray ? "checked" : ""}></div>
    <div class="row"><label>语言</label><select id="lang"><option value="zh-CN" ${c.language === "zh-CN" ? "selected" : ""}>简体中文</option><option value="en" ${c.language === "en" ? "selected" : ""}>English（规划中）</option></select></div>
  </section>
  <div class="apply-bar"><button class="btn" id="saveSettings">保存</button></div>
  <h2>外设识别诊断</h2>
  <section><div class="row"><div><div class="name">真实外设识别</div>
  <div class="desc" id="diagSummary">点「检测」枚举本机 HID 设备；识别不到时把诊断结果复制发给开发者。</div></div>
  <span><button class="btn ghost" id="runDiag">检测</button> <button class="btn ghost" id="copyDiag">复制诊断</button></span></div>
  <div id="diagList"></div></section>
  <h2>品牌适配器</h2>
  <section>${state.adapters.map((a: Any) => `<div class="row">
    <div><span class="name">${esc(a.name)}</span> <span class="muted">${esc(a.license)}</span>
    <div class="desc">${esc(a.role)} · <a href="${a.url}" target="_blank">项目主页</a></div></div>
    <span class="muted" style="color:${a.installed ? "var(--ok)" : "var(--warn)"}">${a.installed ? "已安装" : "未检测到"}</span>
  </div>`).join("")}</section>
  <h2>品牌协议状态</h2>
  <section>${(state.protocols || []).map((pr: Any) => `<div class="row">
    <div><span class="name">${esc(pr.brand)}</span>
    <div class="desc">${Object.entries(pr.features || {}).map(([k, v]) => `${k}:${v === "implemented" ? "已实现" : v === "partial" ? "部分" : "待补"}`).join(" · ")}</div></div>
    <span class="muted">${pr.status === "implemented" ? "已实现" : pr.status === "partial" ? "部分实现" : "待补全"}</span>
  </div>`).join("")}</section>
  <p class="muted">协议借鉴开源项目公开的报文格式自研实现，不复制其代码；写入硬件前会备份并支持限时撤销。UniPeri 本体 MIT 开源。</p>`;
  let lastDiag: Any = null;
  const runDiag = async () => {
    lastDiag = await api("/api/diagnostics");
    const el = document.querySelector("#diagSummary");
    if (el) el.textContent = lastDiag.ok
      ? `平台 ${lastDiag.platform} · HID 接口 ${lastDiag.interfaces.length} 个 · 匹配外设 ${lastDiag.matchedDevices} 台 · 日志 ${lastDiag.logPath || ""}`
      : `识别失败：${lastDiag.error || "未知错误"}`;
    const list = document.querySelector("#diagList");
    if (list) list.innerHTML = (lastDiag.interfaces || []).slice(0, 60).map((i: Any) =>
      `<div class="row"><div><span class="name">${esc(i.product || "未知设备")}</span>
       <div class="desc">${esc(i.manufacturer || "")} · VID ${i.vid.toString(16).padStart(4, "0")} PID ${i.pid.toString(16).padStart(4, "0")} · usage ${i.usagePage ?? "-"}/${i.usage ?? "-"} · 报表 入${i.inputReportLength ?? "-"}/出${i.outputReportLength ?? "-"}/特性${i.featureReportLength ?? "-"}${i.openError ? " · 打开错误 " + i.openError : ""}</div></div></div>`).join("");
  };
  document.querySelector("#runDiag")?.addEventListener("click", runDiag);
  document.querySelector("#copyDiag")?.addEventListener("click", async () => {
    if (!lastDiag) await runDiag();
    const text = JSON.stringify(lastDiag, null, 2);
    try { await navigator.clipboard.writeText(text); toast("诊断结果已复制"); }
    catch {
      const blob = new Blob([text], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = "uniperi-diagnostics.json"; a.click(); toast("诊断文件已下载");
    }
  });
  $("#saveSettings").addEventListener("click", async () => {
    c.demoMode = ($("#demoMode") as HTMLInputElement).checked;
    c.autoSwitchProfiles = ($("#autoSwitch") as HTMLInputElement).checked;
    c.startMinimizedToTray = ($("#tray") as HTMLInputElement).checked;
    c.language = ($("#lang") as HTMLSelectElement).value;
    await saveConfig(); await load();
  });
}

function render() {
  renderNav();
  ({ devices: renderDevices, device: renderDevice, profiles: renderProfiles, settings: renderSettings } as Any)[view]();
}
load();
