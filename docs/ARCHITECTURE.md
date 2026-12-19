# UniPeri 架构

```
src/
  core/
    types.ts          设备/设置/配置类型
    device-db.ts      VID/PID 品牌型号种子库与匹配
    hid.ts            真实 HID 枚举（Linux: /sys/bus/hid；Win/mac 待传输层）
    demo.ts           演示设备（无硬件体验完整 GUI）
    profile-store.ts  本地 JSON 配置持久化 + 按程序匹配配置
    adapters.ts       上游开源工具的外部进程适配器注册表与检测
    protocols/        各品牌协议编解码（自研实现，来源注明）
      razer.ts        implemented
      logitech.ts     partial（HID++ 2.0）
      stubs.ts        ATK/迈从/赛睿/海盗船/耳机（诚实 stub）
  web/                GUI（vanilla TS，深色中文界面，构建 ~13KB）
  server.ts           Bun 单进程：API + 静态服务
tests/                bun test：设备库、配置存储、适配器、协议字节夹具
```

## 轻量设计

- 零运行时依赖；单进程；前端无框架。
- 后台形态目标：托盘常驻仅保留配置监听，内存 < 10 MB（当前为本地 Web GUI，
  托盘壳在路线图中；厂商驱动普遍 200 MB–1 GB）。
- 配置为单个本地 JSON，无账号、无云、无遥测。

## 传输层（待补）

协议模块只负责编解码 HID 报文（纯函数，已单测）。把报文真正写到设备需要
平台传输层：Linux hidraw、Windows HidD_SetFeature、macOS IOHIDManager，
或引入 hidapi 绑定。写入前必须逐型号真机验证，错误报文有变砖风险，
因此 stub 品牌绝不盲写。

## 许可证边界

自有代码 MIT。AGPL/GPL 上游（OpenMouse、HeadsetControl、OpenRGB、
OpenRazer、Solaar）只作为外部进程调用或协议事实参考，不复制代码；
MIT 上游（PeriHub）适配时保留署名。
