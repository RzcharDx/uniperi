# UniPeri — One app for all your peripherals

[中文](README.md) | **English**

A unified, cross-brand configuration tool for mice, keyboards and headsets,
replacing the pile of always-running vendor apps: Logitech G HUB, Razer Synapse,
SteelSeries GG, Corsair iCUE, ATK / MCHOSE drivers, and more.
**No account, no telemetry, local config, minimal background footprint.**

## Screenshots

![Device list](docs/screenshot-dashboard-glass.png)
![Mouse settings](docs/screenshot-mouse-settings-glass.png)
![Peripheral detection diagnostics](docs/screenshot-settings-diagnostics.png)

## Download (Windows)

Download `UniPeri-v0.1.0-windows-x64.exe` from this repository's
**GitHub Releases** page ([Releases](../../releases/latest)),
verify it against `SHA256SUMS.txt` on the same page, then double-click to run.
No installation required.

## Quick start

```bash
bun install        # zero runtime dependencies — actually nothing to install
bun run start      # build the frontend and start; open http://localhost:17654
bun test           # unit tests
bun run compile    # package a single-file executable at dist/uniperi
```

On launch it automatically detects your real local peripherals.
**Demo mode is off by default** (you can enable sample devices in Settings
to explore the full UI without hardware). Real devices are detected via
USB HID enumeration (Windows: SetupAPI + HidD FFI; Linux: hidraw;
macOS: see roadmap).

## Windows build (UniPeri.exe)

Download `UniPeri.exe` and **double-click to run** — no installer,
no Bun/Node required:

1. Double-click `UniPeri.exe`. A black console window appears (showing the
   startup address) and the GUI opens automatically in your default browser
   (http://127.0.0.1:17654; the port auto-increments if taken).
2. Config is stored at `%APPDATA%\UniPeri\config.json`.
3. **To quit**: close the black console window, or press Ctrl+C in it.
   Closing the browser tab does not exit the program.
4. On first run, Windows SmartScreen may show "Windows protected your PC" —
   because the exe is **not code-signed**. Click "More info" → "Run anyway".
   If you'd rather not trust a prebuilt binary, build it yourself from source
   with `bun run compile:win`.

Build the exe yourself (cross-compile from any platform):

```bash
bun run compile:win        # produces dist/UniPeri.exe (single file, frontend embedded)
bun run compile:win:host   # when building on Windows: also embeds icon + version info
```

Known limitations (honestly):

- The exe is ~110 MB, mostly the embedded Bun runtime; the GUI itself is
  ~13 KB. A future Tauri shell will shrink this substantially.
- The GUI is a local web page (opened in your browser), not a native window.
  The program only listens on 127.0.0.1 and makes no outbound connections.
- **Real Windows peripheral detection is implemented** (Bun FFI calling
  setupapi.dll / hid.dll / kernel32: SetupAPI enumerates HID interfaces,
  HidD reads VID/PID/product strings/report lengths, devices are matched
  against the catalog and shown in the device list; writes go through
  HidD_SetFeature / WriteFile, reads through HidD_GetFeature / overlapped
  ReadFile with timeout, with backup-before-write, read-back verification,
  and auto-restore if you don't click "Keep" within 15 seconds).
  **It has not yet been verified on real Windows hardware** — the dev
  environment has no Windows machine, so the first real run is the
  acceptance test. If a device isn't detected: in Settings →
  "Peripheral detection diagnostics", click "Detect", then
  "Copy diagnostics" and send the result back; logs live at
  `%APPDATA%\UniPeri\uniperi.log`. Vendor drivers (G HUB / Synapse etc.)
  running at the same time may claim the device — quit them before testing.

## Why this stack

The goal is "lighter than vendor drivers and existing open-source projects":

- **Bun + TypeScript, zero runtime dependencies**: one process serves both
  the backend API and the static GUI, and `bun build --compile` produces a
  single-file executable. The frontend is hand-written vanilla TS,
  ~13 KB after build. No Electron (100+ MB RAM), no accounts, no cloud.
- The dev environment has no Rust toolchain or WebKitGTK, so Tauri could not
  be built/verified here. Architecturally, the core layer (device catalog /
  protocols / config / adapters) is fully decoupled from the GUI, so it can
  move to a Tauri shell later without core changes. See
  `docs/ARCHITECTURE.md`.

## Architecture: borrow protocols, don't copy code

What we borrow from the open-source community is **each brand's device
protocol** (HID report formats and commands). The GUI, architecture and
config system are all our own. License boundaries are strictly observed:

| Upstream project | License | How UniPeri uses it |
|---|---|---|
| [PeriHub](https://github.com/hex-dump/perihub) | MIT | May adapt with attribution; also usable as an external adapter process |
| [OpenMouse](https://openmouse.app) | AGPL-3.0 | **No code copied**; external-process adapter only, protocols rewritten from facts |
| [HeadsetControl](https://github.com/Sapd/HeadsetControl) | GPL | **No code copied**; external-process adapter only |
| [OpenRGB](https://openrgb.org) | GPL-2.0 | **No code copied**; external-process adapter only (lighting) |
| OpenRazer / Solaar / libratbag | GPL / MIT | **No code copied**; only the protocol facts they document are used to rewrite codecs |

UniPeri's own code is **MIT**. Protocol facts (report layouts, command IDs,
byte offsets) are not copyrightable; our codec implementations are written
independently, with sources noted at the top of each protocol module.

## Protocol implementation status (honest list)

"Implemented" = codec complete + byte-level unit tests passing,
**still pending real-hardware write verification**.
Details, sources and licenses: `docs/protocol-notes.md`.

| Brand | Status | Implemented | Notes |
|---|---|---|---|
| Razer | ✅ implemented | DPI, polling rate (incl. 8K), lighting/per-row frames, game mode, battery | 90-byte reports + XOR CRC |
| VIA/QMK keyboards | ✅ implemented | Keymap get/set, layers, lighting channels, save | Standard protocol (Keychron etc.) |
| Logitech | 🟡 partial | HID++ discovery, DPI, polling rate, battery | Lighting/onboard/sidetone/EQ partial, parameters need real-device confirmation |
| ATK | 🟡 partial | EEPROM reports, DPI stages, polling rate, battery | Button-mapping region TBD |
| SteelSeries | 🟡 partial | Mouse DPI/polling/color, battery, Apex lighting frames | Actuation point awaits public protocol |
| MCHOSE | 🟡 partial | Battery (A5 gen-1 / Realtek family) | DPI etc. writes await captures |
| Corsair | 🟡 partial | NXP/Bragi frames (experimental), battery | Lighting needs per-model LED maps |
| Headsets (generic) | 🟡 partial | Arctis battery/sidetone/ChatMix parsing, Logitech sidetone/EQ encoding | Other brands per-model TBD |
| ASUS ROG/TUF | 🟡 partial | Mouse DPI/polling/LED/profile switching (libratbag facts); Aura keyboard lighting (OpenKey/OpenRGB facts) | Battery/remapping per model |
| Glorious/Redragon etc. (SinoWealth) | 🟡 partial | Command frames, DPI/polling raw-value codecs, config read | Config block needs read-modify-write of the whole block |
| Wooting | 🟡 partial | RGB SDK lighting | Actuation/rapid trigger not in the public SDK — not done |
| Dareu | 🟡 partial | TG/HS keyboard polling rate, lighting, battery query | Remapping/magnetic switches per model |
| WLMouse/Lamzu/Pulsar/VGN etc. (Compx family) | 🟡 partial | Page command frames, DPI stage codecs | Per-model page/command maps |
| MSI / Gigabyte AORUS / NZXT / Alienware / Cherry / Ducky / Fnatic / Mountain / AOC / Lenovo Legion etc. | ⚪ catalog-only | In device catalog, detected | No public upstream protocol encoder — no fake settings shown |

> Decision (2026-12-18): features with no public upstream protocol
> (MCHOSE DPI writes, Corsair lighting LED maps, SteelSeries actuation, etc.)
> are not implemented and not reverse-engineered via packet capture;
> they'll be added if/when upstream publishes them. UniPeri only integrates
> existing open-source protocol work.
> UI decision (same day): unsupported features are **not shown in the UI** —
> a device's settings page only renders controls its protocol actually
> supports (no greyed-out placeholders, no "not supported" hints);
> catalog-only devices show basic info/battery only. Coverage breadth first.

## Device catalog coverage

Fully integrated from upstream supported-device lists (facts: brand / model /
VID / PID / protocol family): PeriHub (MIT), OpenMouse mice + keyboards
(AGPL, facts only), OpenKey + VIA index (MIT), libratbag (MIT),
HeadsetControl (GPL, facts only), OpenRGB keyboards/mice/headsets
(GPL, facts only).
Current catalog: **4,887 USB identities / 764 brands** (including ~600 VIA
custom-keyboard makers; wired/receiver/Bluetooth variants of one model are
separate rows): protocol implemented 2,265, partial 1,293, catalog-only 1,329.
Full audit (per-source upstream counts / included / duplicates / excluded,
plus the not-included list): `docs/catalog-audit.md`.
Mainstream brands are all included: ASUS ROG/TUF, MSI, Gigabyte AORUS,
HyperX, Cooler Master, Roccat, EVGA, NZXT, Alienware, Cherry, Ducky,
Fnatic, Mountain, AOC, Lenovo Legion, plus ATK, MCHOSE, Pulsar, Lamzu,
WLMouse, VGN, Rapoo, Dareu, AJAZZ, Royal Kludge, AULA, and more.
The catalog is searchable at the bottom of the Devices page.
Generator: `tools/gen-catalog.py`; data: `src/core/catalog-data.ts`.

Writes use backup + read-back verification + 15-second timed undo —
the app never pretends a write succeeded.

## Features

Three clean pages: **Devices → Profiles → Settings**.
Visual style follows Apple HIG / Liquid Glass (referencing the open-source
apple-design skill, dickwu/apple-design-skill, MIT): the content layer is a
grouped list (light-grey background + white grouped cards / pure-black
background + #1c1c1e cards in dark mode), while the functional layer
(floating sidebar, capsule tab bar on narrow screens, toasts) uses Liquid
Glass material (layered translucency + backdrop blur/saturate + specular
edge highlights + soft shadows, over a very subtle ambient color glow for
the glass to refract). The profile switcher and the "Apply to device" bar
are floating glass toolbars with content scrolling beneath them. System blue
is the single accent color; iOS-style switches, capsule buttons and segmented
controls have elastic press transitions. Respects the system
"Reduce transparency / Reduce motion / Increase contrast" settings.
Light / dark / follow-system appearance (switch at the bottom of the sidebar).

- **Devices**: all peripherals in one list (model/brand/connection/battery),
  current profile switcher on top; tap a device for settings: DPI stages,
  polling rate (125–8000 Hz), button remapping, RGB lighting,
  headset 5-band EQ + presets, sidetone
- **Profiles**: one profile holds settings for all devices, auto-switching
  by foreground game process (e.g. Overwatch.exe)
- **Settings**: demo mode, auto-switching, minimize to tray, language;
  brand adapter (PeriHub / OpenMouse / HeadsetControl / OpenRGB)
  install status also lives here
- Config stored as local JSON; no account, no telemetry

## Roadmap

### Protocol phase done (2026-12-18); next: real-hardware verification

Brand protocol codecs are integrated per `docs/protocol-notes.md`, and the
Windows HID transport layer is implemented (FFI). Next step is acceptance
testing of detection and writes on a real Windows machine (the diagnostics
page copies results in one click). Remaining items with no public upstream
protocol (MCHOSE DPI writes, Corsair lighting, SteelSeries actuation, etc.)
follow the standing rule: not done, not shown, until upstream publishes.
macOS IOHID transport is still TBD (Windows FFI and Linux hidraw are done).

### Later

1. macOS HID enumeration and write transport (IOHID native bindings)
2. Tray residency + foreground-app watching (system-level profile auto-switch)
3. Tauri desktop shell (core unchanged) to cut binary size
4. Community device database: model PIDs and capability tables via PR

## Test report (v0.1.0 pre-release self-test, 2026-12-18)

Dev environment is Linux with no Windows machine; the following was actually
run before packaging:

| Item | Method | Result |
|---|---|---|
| Unit tests | `bun test` (protocol byte fixtures, catalog coverage, Windows transport pure functions, simulated enumeration) | 61 pass / 0 fail |
| Simulated Windows enumeration | Mock SetupAPI/HidD records (Logitech/Razer/ATK/ROG/SteelSeries Arctis/MCHOSE/MSI + unknown brand) through the full matching pipeline | Brand/model/type/controls correct; MCHOSE battery-only, MSI no controls, unknown brand filtered |
| Single-file binary smoke test | Same code compiled as a Linux single-file binary; request `/`, `/app.js`, `/api/state`, `/api/diagnostics`, `/api/catalog` | All 200, demo fallback works, log file generated |
| GUI screenshots | Headless Chromium opens Devices/Settings and clicks "Detect" | 0 page errors (see docs/screenshot-*.png) |
| Windows EXE | `bun build --compile --target=bun-windows-x64` cross-compile, checked with `file` | PE32+ x86-64 |
| EXE under Wine | No Wine on this machine and not quickly installable (no apt cache, /tmp too small) | **Not tested** |

**Only a real Windows machine can verify**: SetupAPI/HidD FFI enumeration of
real peripherals, HidD_SetFeature/WriteFile writes with read-back, and the
SmartScreen flow. For the first real run, quit vendor drivers first; if a
device isn't detected, use Settings → "Copy diagnostics" to report back.

## License

MIT, see [LICENSE](LICENSE). Upstream projects keep their own licenses
(see table above). UniPeri is not affiliated with any peripheral vendor.
