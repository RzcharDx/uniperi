# UniPeri v0.1.0

一个软件管全部外设：跨品牌鼠标 / 键盘 / 耳机统一配置，替代
G HUB / Synapse / GG / iCUE / ATK·迈从驱动等厂商后台软件。
无账号、无遥测、本地配置。

## 下载

- `UniPeri-v0.1.0-windows-x64.exe` — Windows x64 单文件版，双击运行，
  自动打开浏览器 GUI（127.0.0.1:17654）。无需安装。
- `SHA256SUMS.txt` — 校验和，下载后请核对。

首次运行 Windows 可能弹 SmartScreen（exe 未做代码签名）：
点「更多信息」→「仍要运行」。退出：关闭黑色控制台窗口。

## 本版内容

- Apple HIG / Liquid Glass 风格 GUI：设备 / 配置 / 设置三页，
  浅色 / 深色 / 跟随系统；不支持的调节项直接不显示。
- 设备目录 4887 条 USB 身份 / 764 品牌，全量整合上游开源项目
  支持列表（PeriHub、OpenMouse、OpenKey+VIA、libratbag、
  HeadsetControl、OpenRGB），审计见 docs/catalog-audit.md。
- Windows 真实外设识别：SetupAPI + HidD（Bun FFI），枚举 HID
  接口、匹配目录、显示真实设备；写入 HidD_SetFeature/WriteFile，
  备份 + 读回验证 + 15 秒未确认自动恢复。
- 协议：雷蛇、VIA/QMK 完整；罗技、ATK、赛睿、迈从、海盗船、
  ROG、耳机等部分实现（仅整合上游已公开协议，借协议事实、
  自研实现，MIT 上游适配署名，GPL/AGPL 不复制代码）。
- 外设识别诊断页：一键检测 + 复制诊断结果；日志
  `%APPDATA%\UniPeri\uniperi.log`。

## 已知限制（诚实清单）

- 本版在 Linux 开发环境完成并自测（60/60 单测、模拟 Windows
  枚举、单文件冒烟、无头 GUI 截图 0 错误），**尚未在真实
  Windows 硬件上验证**；首次真机运行即验收，识别/写入问题请
  附诊断结果反馈。测试时请先退出厂商驱动避免抢占设备。
- exe 约 110 MB（内嵌 Bun 运行时）；GUI 为本地网页。
- 上游无公开协议的功能不做、不显示（如迈从 DPI 写入、
  海盗船灯光逐型号图、赛睿触发行程）。
- macOS 暂无原生 HID 枚举（演示模式）。

## 许可证

MIT。协议事实来源与署名见 README 与 docs/protocol-notes.md。
