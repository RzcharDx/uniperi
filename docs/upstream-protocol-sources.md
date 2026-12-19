# UniPeri 可借鉴开源协议来源清单（2026-12-18 核对）

## 多品牌聚合类
- PeriHub（MIT）：345 款鼠标键盘、15 品牌（罗技49/雷蛇148/海盗船57/赛睿39/华硕21/酷冷/荣耀Glorious/Pulsar/Lamzu/Roccat/EVGA/EVision/Artery 等），16 款真机确认，其余实验/只读。借鉴：协议实现与设备库，MIT 可改写署名。
- OpenMouse（AGPL-3.0）：281 款鼠标、45 品牌，含 ATK、迈从 MCHOSE、雷柏 Rapoo、达尔优 Dareu、VGN、ATK、Attack Shark、Lamzu、WLMouse、Keychron、罗技、雷蛇、赛睿、海盗船、HyperX 等；键盘在扩展（Wooting/Keychron HE/赛睿 Apex Pro）。借鉴：协议事实自研实现，不抄代码。
- OpenRGB（GPL-2.0）：只管灯光，键盘89/鼠标64/耳机14 类控制器，海盗船/雷蛇/罗技/赛睿/HyperX/Ducky/Wooting/QMK 等。借鉴：灯光协议事实或外部进程适配。
- HeadsetControl（GPL）：耳机，罗技/ASTRO、赛睿 Arctis、海盗船 Void/Virtuoso、HyperX、雷蛇 BlackShark、迈从 V9 Pro、Audeze、Sony INZONE、Jabra、Roccat 等。借鉴：外部适配或协议事实。
- OpenKey（MIT）：键盘，41+ 协议族，黑爵 AJAZZ、RK、狼蛛 AULA、达尔优、Akko/魔极客、Wooting、罗技、雷蛇、赛睿、海盗船、华硕、QMK/VIA/Vial 等。借鉴：MIT，国产键盘协议宝库。

## 单品牌/单协议类
- OpenRazer（GPL-2.0+）：雷蛇鼠标键盘耳机协议事实来源。
- Solaar（GPL-2.0+）：罗技 HID++ 协议/电量。
- libratbag/Piper（MIT）：罗技/赛睿/Roccat/华硕/SinoWealth 芯片鼠标（荣耀、红龙等）。
- ckb-next（GPL）：海盗船键盘鼠标。
- rivalcfg：赛睿鼠标。
- QMK/VIA/Vial（GPL）：客制化键盘标准协议，Keychron 等。
- atk68 等：ATK 键盘协议（MIT/AGPL 混合，逐个核对）。

## 使用原则
MIT：可改写复用+署名。GPL/AGPL：只借协议事实（报文格式/指令），自研实现，注明出处；或外部进程调用。
