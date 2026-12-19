# UniPeri — 一个软件，管全部外设

**中文** | [English](README.en.md)

跨品牌鼠标 / 键盘 / 耳机统一配置工具，替代罗技 G HUB、雷蛇 Synapse、赛睿 GG、
海盗船 iCUE、ATK / 迈从驱动等一堆后台常驻的厂商软件。
**无账号、无遥测、本地配置、极低后台占用。**


## 截图

![设备列表](docs/screenshot-dashboard-glass.png)
![鼠标设置](docs/screenshot-mouse-settings-glass.png)
![外设识别诊断](docs/screenshot-settings-diagnostics.png)

## 下载（Windows）

到本仓库的 **GitHub Releases** 页面下载
`UniPeri-v0.1.0-windows-x64.exe`（发布后链接在此：
[Releases](../../releases/latest)），
对照同页 `SHA256SUMS.txt` 校验后双击运行。无需安装。

## 快速开始

```bash
bun install        # 零运行时依赖，其实什么都不用装
bun run start      # 构建前端并启动，打开 http://localhost:17654
bun test           # 单元测试
bun run compile    # 打包单文件可执行程序 dist/uniperi
```

打开即自动识别本地真实外设，**演示模式默认关闭**（可在「设置」里开启示例设备，
无硬件也能体验完整界面）；真实设备通过 USB HID 枚举自动识别
（Windows：SetupAPI + HidD FFI；Linux：hidraw；macOS 见路线图）。

## Windows 版（UniPeri.exe）

下载 `UniPeri.exe` 后**双击即可运行**，不用安装、不用装 Bun/Node：

1. 双击 `UniPeri.exe`，直接打开 UniPeri 应用窗口（独立窗口，不打开浏览器、
   没有黑色控制台）。窗口内嵌 Microsoft Edge WebView2 渲染界面，
   本地服务在后台运行（只监听 127.0.0.1:17654，不对外联网）。
   Windows 11 / 近期 Windows 10 已自带 WebView2 运行时；若缺失，
   程序会弹窗提示，可从微软官网免费安装，或临时用浏览器打开。
2. 配置保存在 `%APPDATA%\UniPeri\config.json`。
3. **退出**：关闭 UniPeri 窗口即可，后台服务会随之结束。
4. 首次运行 Windows 可能弹 SmartScreen「Windows 已保护你的电脑」——
   因为 exe **没有代码签名证书**。点「更多信息」→「仍要运行」即可；
   不放心的话可以对照源码自行用 `bun run compile:win` 构建。

自己构建 exe（任意平台交叉编译）：

```bash
bun run compile:win        # 产出 dist/UniPeri.exe（单文件，前端资源已内嵌）
bun run compile:win:host   # 在 Windows 上构建时用这个，额外带图标与版本信息
```

已知限制（说实话）：

- exe 约 121 MB，主要是内嵌的 Bun 运行时与 .NET 窗口外壳；GUI 本身只有 ~13 KB。
- 窗口为原生 WinForms + WebView2 外壳（源码在 `shell/`），界面由本地服务提供；程序只监听 127.0.0.1，不对外联网。
- **Windows 真实外设识别已实现**（Bun FFI 调 setupapi.dll / hid.dll /
  kernel32：SetupAPI 枚举 HID 接口、HidD 读 VID/PID/产品名/报表长度，
  按目录匹配后显示在设备列表；写入走 HidD_SetFeature / WriteFile，
  读取走 HidD_GetFeature / 重叠 ReadFile 超时，写入前备份、读回验证、
  15 秒未点「确认保留」自动恢复）。**尚未在真实 Windows 硬件上验证过**
  ——开发环境没有 Windows 机器，第一次真机运行就是验收测试。
  识别不到时：设置页「外设识别诊断」点「检测」，再点「复制诊断」
  把结果发回；日志在 `%APPDATA%\UniPeri\uniperi.log`。
  厂商驱动（G HUB / Synapse 等）同时开着可能抢占设备，测试时请先退出。

## 为什么是这个技术栈

目标是「比厂商驱动和现有开源项目更轻」：

- **Bun + TypeScript，零运行时依赖**：一个进程同时承担后端 API 与静态 GUI 服务，
  可 `bun build --compile` 打成单文件可执行程序；前端是手写 vanilla TS，
  构建后仅 ~13 KB。没有 Electron（动辄 100+ MB 内存），没有账号与云服务。
- 本开发环境无 Rust 工具链与 WebKitGTK，Tauri 无法在此构建验证；
  架构上核心层（设备库 / 协议 / 配置 / 适配器）与 GUI 完全解耦，
  后续可平移到 Tauri 壳，核心代码不用改。详见 `docs/ARCHITECTURE.md`。

## 设备目录覆盖

从上游支持列表全量整合（事实：品牌/型号/VID/PID/协议族）：PeriHub（MIT）、
OpenMouse 鼠标+键盘（AGPL，仅事实）、OpenKey + VIA 索引（MIT）、
libratbag（MIT）、HeadsetControl（GPL，仅事实）、OpenRGB 键盘/鼠标/耳机（GPL，仅事实）。
当前目录 **4887 条 USB 身份 / 764 个品牌**（含约 600 个 VIA 客制化键盘厂商；
同一型号有线/接收器/蓝牙各一行）：协议已实现 2265、部分实现 1293、仅目录收录 1329。
完整审计（每来源上游数/收录/重复/排除及未收录清单）见 `docs/catalog-audit.md`。
主流品牌均已收录：ASUS ROG/TUF、MSI、技嘉 AORUS、HyperX、酷冷、Roccat、
EVGA、NZXT、Alienware、Cherry、Ducky、Fnatic、Mountain、AOC、联想拯救者，
以及 ATK、迈从、Pulsar、Lamzu、WLMouse、VGN、雷柏、达尔优、黑爵、RK、狼蛛等。
设备页底部可搜索目录。生成脚本 `tools/gen-catalog.py`，数据 `src/core/catalog-data.ts`。

写入流程带备份 + 读回验证 + 15 秒限时撤销，绝不假装已写入。

## 功能

界面三页，简洁明了：**设备 → 配置 → 设置**。
视觉采用 Apple HIG / Liquid Glass 风格（参考开源 apple-design skill，
dickwu/apple-design-skill，MIT）：内容层为分组列表（浅灰底 + 白色分组卡 /
深色纯黑底 + #1c1c1e 卡），功能层（悬浮侧边栏、窄屏胶囊标签栏、提示条）
使用 Liquid Glass 液态玻璃材质（多层半透明 + backdrop blur/saturate + 镜面高光边缘 +
柔和投影，背景有极淡的环境色光晕供玻璃折射）；配置切换条与「应用到设备」操作条
为悬浮玻璃工具栏，内容在其下滚动；系统蓝为唯一强调色，iOS 式开关、胶囊按钮与
分段控件带弹性按压过渡。尊重「减少透明度 / 减少动态效果 / 增强对比度」系统设置。
支持浅色 / 深色 / 跟随系统（侧边栏底部「外观」切换）。

- **设备**：全部外设一列（型号/品牌/连接方式/电量），顶部切换当前配置，
  点设备进入设置：DPI 档位、回报率（125–8000 Hz）、按键映射、
  RGB 灯光、耳机 5 段 EQ + 预设、侧音
- **配置**：一套配置包含全部设备设置，按游戏进程自动切换（如 Overwatch.exe）
- **设置**：演示模式、自动切换、托盘最小化、语言；品牌适配器
  （PeriHub / OpenMouse / HeadsetControl / OpenRGB）安装状态也在这里
- 配置存本地 JSON，无账号、无遥测

## 路线图

### 协议阶段已完成（2026-12-18），下一步真机验证

各品牌协议编解码已按 `docs/protocol-notes.md` 接入，Windows HID 传输层已实现（FFI）。
下一步是 Zhang 在 Windows 真机验收识别与写入（诊断页可一键复制结果）；
上游无公开协议的剩余项（迈从 DPI 写入、海盗船灯光、赛睿触发行程等）
按既定规则不做、不显示，等上游公开后再接。
macOS IOHID 传输层待补（Windows FFI 与 Linux hidraw 已实现）。

### 后续

1. macOS HID 枚举与写入传输层（IOHID 原生绑定）
2. 托盘常驻 + 前台程序监听（自动切配置的系统级实现）
3. Tauri 桌面壳（核心层不变），进一步降低体积
4. 社区设备数据库：型号 PID 与能力表接受 PR

## 测试报告（v0.1.0 发布前自测，2026-12-18）

开发环境为 Linux、无 Windows 真机，以下为打包前实际执行的验证：

| 项目 | 方法 | 结果 |
|---|---|---|
| 单元测试 | `bun test`（协议字节夹具、目录覆盖、Windows 传输纯函数、模拟枚举） | 61 pass / 0 fail |
| 模拟 Windows 枚举 |mock SetupAPI/HidD 记录（罗技/雷蛇/ATK/ROG/赛睿 Arctis/迈从/MSI + 未知品牌）走完整匹配管线 | 品牌/型号/类型/控件正确；迈从仅电量、MSI 无控件、未知品牌过滤 |
| 单文件二进制冒烟 | 同一份代码编译 Linux 单文件运行，请求 `/`、`/app.js`、`/api/state`、`/api/diagnostics`、`/api/catalog` | 全部 200，演示模式回退正常，日志文件生成 |
| GUI 截图 | 无头 Chromium 打开设备/设置页并点「检测」 | 0 页面错误（见 docs/screenshot-*.png） |
| Windows EXE | `bun build --compile --target=bun-windows-x64` 交叉编译，`file` 校验 | PE32+ x86-64 |
| Wine 实跑 EXE | 本机无 Wine 且无法快速安装（无 apt 缓存、/tmp 空间不足） | **未测** |

**只有 Windows 真机能验证的**：SetupAPI/HidD FFI 枚举真实外设、
HidD_SetFeature/WriteFile 写入与读回、SmartScreen 提示流程。
首次真机运行请先退出厂商驱动，识别不到时用设置页「复制诊断」反馈。

## 许可证

MIT，见 [LICENSE](LICENSE)。上游项目各自许可证见上表，UniPeri 与各品牌厂商无关联。
