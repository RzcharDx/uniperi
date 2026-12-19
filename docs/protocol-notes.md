# UniPeri 协议笔记：来源、许可证与实现状态（2026-12-18）

原则：借协议事实、自己实现。MIT 上游可适配并署名；AGPL/GPL 上游
不复制代码，只引用其记录的报文格式/命令 ID 等事实，编解码独立编写。
所有「已实现」均为编解码 + 字节级单测通过，**未经真机写入验证**。

| 品牌/协议 | 来源（许可证） | 已实现 | 部分/待补 | 真机验证需要 |
|---|---|---|---|---|
| Logitech HID++ 2.0 | Solaar、libratbag（GPL，事实）；PeriHub（MIT） | feature 发现、DPI 0x2201、回报率 0x8060、电量 0x1004/0x1000 | 灯光 0x8070 区域效果、板载配置 0x8100 扇区、侧音 0x8300/EQ 0x8310 缩放、扩展回报率 0x8061 | 各型号 feature 索引与参数抓包确认 |
| Razer | OpenRazer（GPL，事实）；PeriHub（MIT） | DPI、回报率（含 2K/4K/8K 0x00/0x40）、静态灯光、逐行自定义帧、游戏模式 LED、亮度、电量 | 按键绑定/宏（0x02/0x0d、0x12 因型号而异）、板载配置（上游亦未明） | transaction id 逐型号确认 |
| ATK/VXE/VGN | 社区逆向文档 MyATxMouseControl、atkctl、vxe-ctl（协议事实）；OpenMouse（AGPL，事实） | 17B EEPROM 报文+校验和、DPI 档位/颜色、回报率（含 8K）、电量、设备 ID | 按键映射 EEPROM 区、键盘协议（atk68 等，许可证逐源核对） | 不同接收器/型号 EEPROM 图差异 |
| MCHOSE 迈从 | A5 一代 Web 驱动、BatteryHub/M HUB 协议事实；OpenMouse（AGPL，事实） | A5 一代电量查询/解析、Realtek 系反转载荷帧与电量解析、设备信息查询 | DPI/回报率/灯光写入（设置页字节图未完整公开）、V9 Pro 耳机电量 | 真机抓包 M HUB 写入报文 |
| SteelSeries 赛睿 | rivalcfg（GPL，事实）；PeriHub（MIT） | 鼠标两代报文（32B/64B）、DPI 预设、回报率、区域颜色/效果、保存、电量查询、Apex 直连灯光帧 | 按键映射字段、Apex 触发行程/快速触发（未完整公开） | TrueMove DPI 字节表逐型号校准 |
| Corsair 海盗船 | ckb-next、OpenRGB（GPL，事实）；PeriHub（MIT） | NXP 读命令帧、Bragi 属性 get/set 帧（实验）、电量解析 | 灯光（需软件模式+逐型号 LED 图）、改键/板载配置 | Bragi 属性 ID 逐设备族确认 |
| 耳机通用 | HeadsetControl（GPL，事实）；内核 hid-steelseries | Arctis 电量（7/Nova Pro/1/9）、设置块解析（侧音/ChatMix）、侧音写入、罗技 HID++ 侧音/EQ 编码 | Corsair Void/Virtuoso、HyperX、BlackShark、迈从 V9 Pro 写入 | 逐型号报表布局抓包 |
| VIA/QMK 键盘 | VIA 公开命令集/QMK via.h（GPL，事实）；OpenKey（MIT） | 协议版本、键位 get/set、层数、键位缓冲、灯光通道（亮度/效果/速度/颜色）、保存 | 宏缓冲编辑 UI、Vial 扩展 | 不同固件协议版本差异 |

## 传输层
- Linux：hidraw 已实现（/sys/class/hidraw 枚举 + /dev/hidraw* 读写）。
- Windows：需 SetupAPI + HidD_SetFeature/GetFeature 原生绑定（Tauri/Rust 壳），当前为明确报错的 stub。
- macOS：需 IOHIDManager/IOHIDDeviceSetReport 原生绑定，同上。
- WebHID：浏览器（Chromium）可直连设备，是 Web 版 GUI 的备选传输；
  Bun 服务进程内不可用。

## 写入安全设计（参考 PeriHub 做法，自研实现）
写入前备份当前设置 → 逐条写入协议报文 → 有查询命令的做读回验证 →
15 秒内未确认自动恢复备份（ApplySession，src/core/apply.ts）。
无法编码的功能如实列入 skipped，绝不假装写入。

## 覆盖扩展（2026-12-18 第二轮）
目录 953 条/111 品牌（implemented 152 / partial 611 / catalog-only 190），
来源与许可证见 src/core/catalog-data.ts 头注；生成脚本 tools/gen-catalog.py。
新增协议族（自研实现+字节单测，未真机验证）：
- ASUS ROG/TUF：鼠标 libratbag（MIT）命令 0x3151 设置/0x2851 LED/0x0350 保存，
  DPI=(v*50+50)；Aura 键盘 OpenKey asus-rog（MIT，OpenRGB 事实）0x51 0x2C 效果、0x50 0x55 保存。
- SinoWealth（Glorious/红龙等）：libratbag（MIT）6B 命令帧、DPI raw=dpi/100、回报率 raw 1..4。
- Wooting：RGB SDK 灯光 RGB565 打包；触发行程不在公开 SDK，不做、不显示。
- Dareu TG/HS：OpenKey dareu-tg（MIT）64B 头 [target,size,class,cmd,profile,0,payload]。
- Compx（WLMouse/Lamzu/Pulsar/VGN 等）：OpenMouse compx 事实（AGPL）64B 页命令帧、DPI 档位 BE 编解码。
- MSI/技嘉/NZXT/Alienware/Cherry/Ducky/Fnatic/Mountain/AOC/联想等主流品牌：
  目录收录（公开 VID，pid=0 品牌级，不编造 PID），无公开编码器 = catalog-only，界面仅显示信息。
界面规则：不支持的控件不渲染（capabilitiesFor 按协议 features+编码器存在性过滤）。
