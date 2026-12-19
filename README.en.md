# UniPeri — One app for all your peripherals

[中文](README.md) | **English**

A cross-brand configuration tool for mice, keyboards and headsets,
replacing the pile of vendor apps (G HUB, Synapse, iCUE, …).
No account, no telemetry, config stored locally.

## Screenshots

![Device list](docs/screenshot-dashboard-glass.png)
![Mouse settings](docs/screenshot-mouse-settings-glass.png)
![Peripheral detection diagnostics](docs/screenshot-settings-diagnostics.png)

## Download (Windows)

Download `UniPeri.exe` from [GitHub Releases](../../releases/latest)
and double-click to run — no installation.
It opens the UniPeri app window directly (standalone window, no browser);
the UI is rendered by system WebView2 (built into Windows 11 / recent
Windows 10; the app prompts to install it if missing).
The exe is unsigned — on the SmartScreen prompt, choose
"More info" → "Run anyway".
Config lives at `%APPDATA%\UniPeri\config.json`; close the window to quit.

## Features

- Auto-detects local peripherals on launch (USB HID enumeration); demo mode off by default
- Device catalog of 4,887 entries / 764 brands, searchable on the Devices page
- Shows only protocol-supported controls: DPI, polling rate, button remapping, RGB lighting, headset EQ / sidetone, …
- Writes use backup + read-back verification, auto-restoring if unconfirmed within 15 seconds
- Profiles hold settings for all devices and can auto-switch by foreground game process
- Light / dark / follow-system appearance, Apple HIG / Liquid Glass style UI
- If a device isn't detected, Settings → "Peripheral detection diagnostics" copies a report in one click

## Supported brands

Logitech, Razer, SteelSeries, Corsair, ASUS ROG/TUF, MSI, Gigabyte AORUS,
HyperX, Cooler Master, Roccat, EVGA, NZXT, Alienware, Cherry, Ducky,
Lenovo Legion, plus ATK, MCHOSE, Pulsar, Lamzu, WLMouse, VGN, Rapoo,
Dareu, AJAZZ, Royal Kludge, AULA, and more.
Being in the catalog doesn't mean everything is adjustable — what you can
change is exactly what the device page shows.

## Development

```bash
bun run start        # build the frontend and start; open http://localhost:17654
bun test             # unit tests
bun run compile      # package a single-file executable at dist/uniperi
bun run compile:win  # cross-compile the Windows server dist/UniPeri.exe
```

Zero runtime dependencies — no `bun install` needed. The Windows
standalone-window shell lives in `shell/` (C# WinForms + WebView2,
.NET 8, embeds the server exe at publish time).

## Tech stack

Bun + TypeScript in a single process (backend API + static GUI),
hand-written vanilla TS frontend (~13 KB), no Electron, no accounts or
cloud. Windows uses SetupAPI/HidD FFI for enumeration and writes, Linux
uses hidraw; listens on 127.0.0.1 only, no outbound traffic.

## License

MIT, see [LICENSE](LICENSE). Device catalog and protocol information
reference open-source projects including PeriHub, OpenMouse, OpenKey / VIA,
libratbag, HeadsetControl and OpenRGB, each under its own license.
UniPeri is not affiliated with any peripheral vendor.
