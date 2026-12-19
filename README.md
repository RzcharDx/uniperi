# UniPeri — 一个软件，管全部外设

**中文** | [English](README.en.md)

跨品牌鼠标 / 键盘 / 耳机统一配置工具，替代 G HUB、Synapse、iCUE 等一堆厂商软件。
无账号、无遥测、配置存本地。

## 截图

![设备列表](docs/screenshot-dashboard-glass.png)
![鼠标设置](docs/screenshot-mouse-settings-glass.png)
![外设识别诊断](docs/screenshot-settings-diagnostics.png)

## 下载（Windows）

到 [GitHub Releases](../../releases/latest) 下载 `UniPeri.exe`，双击运行，无需安装。
双击直接打开 UniPeri 应用窗口（独立窗口，不开浏览器）；界面由系统 WebView2
渲染（Windows 11 / 近期 Windows 10 自带，缺失时程序会提示安装）。
exe 未签名，SmartScreen 提示时选「更多信息」→「仍要运行」。
配置保存在 `%APPDATA%\UniPeri\config.json`，关闭窗口即退出。

## 功能

- 打开即自动识别本地外设（USB HID 枚举），演示模式默认关闭
- 设备目录 4,887 条 / 764 个品牌，设备页可搜索
- 只显示协议支持的调节项：DPI、回报率、按键映射、RGB 灯光、耳机 EQ / 侧音等
- 写入带备份 + 读回验证，15 秒内未确认自动恢复
- 配置（Profile）包含全部设备设置，可按前台游戏进程自动切换
- 浅色 / 深色 / 跟随系统，Apple HIG / Liquid Glass 风格界面
- 识别不到时，设置页「外设识别诊断」可一键复制诊断结果反馈

## 支持品牌

罗技、雷蛇、赛睿、海盗船、华硕 ROG/TUF、MSI、技嘉 AORUS、HyperX、酷冷、
Roccat、EVGA、NZXT、Alienware、Cherry、Ducky、联想拯救者，以及 ATK、迈从、
Pulsar、Lamzu、WLMouse、VGN、雷柏、达尔优、黑爵、RK、狼蛛等。
目录收录不等于全部可调，能调的项目以设备页实际显示为准。

## 开发

```bash
bun run start        # 构建前端并启动，打开 http://localhost:17654
bun test             # 单元测试
bun run compile      # 打包单文件可执行程序 dist/uniperi
bun run compile:win  # 交叉编译 Windows 服务端 dist/UniPeri.exe
```

零运行时依赖，无需 `bun install`。Windows 独立窗口外壳在 `shell/`
（C# WinForms + WebView2，.NET 8 发布时内嵌服务端 exe）。

## 技术栈

Bun + TypeScript 单进程（后端 API + 静态 GUI），前端手写 vanilla TS（~13 KB），
无 Electron、无账号与云服务。Windows 走 SetupAPI/HidD FFI 枚举与写入，
Linux 走 hidraw；只监听 127.0.0.1，不对外联网。

## 许可证

MIT，见 [LICENSE](LICENSE)。设备目录与协议信息参考 PeriHub、OpenMouse、
OpenKey / VIA、libratbag、HeadsetControl、OpenRGB 等开源项目，各自许可证归原项目。
UniPeri 与各品牌厂商无关联。
