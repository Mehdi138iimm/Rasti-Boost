# Changelog

## 0.3.0 — 2026-12-31

### Added

- **Theme system (10 built-in themes + Christmas):** Midnight (default), Obsidian, Cyber Neon, Aurora, Ocean, Crimson, Emerald, Amethyst, Solar and Minimal Light. Themes are CSS variables written to `<html>` by `themeService.applyThemeToDom`, so the whole UI re-themes instantly with no React re-render and no restart. Because the palette lives in the existing Tailwind tokens, charts, rings, glass cards and tooltips follow the theme as well.
- **Theme Studio** (Settings → استودیو تم / Theme Studio): live preview (apply or cancel), color swatches and a mini dashboard preview per theme, custom theme editor (13 colors + 4 chart colors + light flag) with live preview, duplicate, delete, import and export as JSON. Import validates the file structure and requires `#rrggbb` colors; nothing is executed.
- **Seasonal Christmas theme — Winter Wonderland:** always available but never applied automatically. Remembers the previous theme and returns to it with one click (banner or sidebar switch). Options: Christmas decorations (banner / ribbon), snowfall on/off (off by default), snow density (low 20 / medium 40 / high 80) and performance notes. Snow is a single lightweight canvas that pauses when the window is hidden and stops during game sessions, in Ultra Lightweight Mode, when animations are off or when Windows reduced motion is on.
- **Sound & audio system (optional, off by default):** 14 events (click, success, error, warning, boost, game detected, session start/end, optimized, theme changed, settings saved, dialog open/close, hover), master volume, hover sounds (off by default), auto-mute during game sessions. 5 built-in packs (Default, Cyber, Soft, Gaming, Christmas) synthesized at play time with WebAudio (no audio files bundled, nothing downloaded). Custom packs: create, rename, delete, export/import as JSON with audio embedded as data URLs, assign a WAV/OGG/MP3 file (max 1.5 MB, validated by extension and size) per event; files are stored in IndexedDB and events without a file fall back to the built-in Default sound. AudioContext is created lazily on the first sound.
- **Animations & Ultra Lightweight Mode** (Settings → عملکرد / Performance): toggle decorative animations; Ultra Lightweight Mode turns off all decorations, snow, animations and UI sounds, removes blur/extra shadows and throttles chart points (at most one update every 3 s). Both are also disabled/honoured automatically when Windows asks for reduced motion.
- **Redesigned shell:** collapsible sidebar (228 px ↔ 68 px, persisted) with grouped navigation (Monitor & optimize / Tools / System), top bar with monitoring status, CPU/RAM chips, Boost Now button and Settings shortcut, Christmas ribbon and banner, quick-actions row on the dashboard.
- **Settings center:** sticky save bar and 11 section tabs — General, Appearance, Theme Studio, Sound & audio, Animations, Performance, Monitoring, Notifications, Language, Advanced, About. All existing options, targets, allowlist, cloud sync, update and restore controls are preserved.
- Full Persian (RTL) and English (LTR) translations for every new string.
- `docs/reports/UI-Redesign-Report.md`: measured bundle sizes before/after and what was verified.

### Changed

- Remaining hardcoded chart and ring colors in Benchmark, CPU optimizer, RAM manager and shared UI components now use theme CSS variables.
- Settings navigation, modal dialogs and toasts trigger the optional UI sounds; dialogs get `role="dialog"` and a subtle pop-in animation.

### Tested

- `npm run build` (`tsc --noEmit` + `vite build`): passed.
- `cargo check -p rasti-boost --target x86_64-pc-windows-msvc` and `cargo test -p rasti-core --target x86_64-pc-windows-msvc`: see release notes; no Rust logic changed in this version.
- Browser preview (Vite dev server, mock backend): 10 theme cards render and Apply switches the DOM theme instantly (checked `minimal-light`: light flag, background, text and accent variables); Christmas toggle switches the theme, shows the ribbon and banner, persists snow/density prefs and mounts the snow canvas when no game is active; theme JSON import rejects invalid JSON and invalid schema, accepts a valid theme, applies, exports and duplicates it; Ultra Lightweight switch sets both the pref and the `ultra-light` class; language switch changes `dir` to `ltr` and back to `rtl`; sound settings persist enabled/pack; no console errors.

### Not tested

- The release `.exe` was not run interactively here: runtime CPU/RAM of the new UI, the sound output itself (audible check) and the snowfall animation were not measured/seen; only bundle size and the mock-mode browser preview were checked.
- Snowfall was not visually reviewed while animating: the preview tab was hidden (`document.hidden`) during the check, which pauses the loop by design, and the mock backend reports an active game.
- Imported custom sound files (WAV/OGG/MP3) were not played back in a real run.

## 0.2.2 — 2026-12-31

### Fixed

- FPS engine (`fps_monitor.rs`): the trace session used the private-logger flag together with real-time mode. Windows does not allow that combination (StartTrace returned error 5) and private sessions only see the calling process, so no game frame could ever be counted. The session is now a normal system-wide real-time ETW session (the same mode PresentMon uses), uses the QPC timestamp of each event, retries once after a stale session (error 183), and reports a clear reason when Windows denies access.
- Ping row always showed `—`: the ICMP echo request used a TTL of 0, so Windows returned `IP_TTL_EXPIRED_TRANSIT`. TTL is now 128 and the live test gets a reply.
- GPU sensors had no values on AMD cards: added optional `gpu_adl.rs` (AMD driver library `atiadlxx.dll`, loaded dynamically) for GPU usage, temperature (OverdriveN, fallbacks Overdrive5/6), fan speed and engine clock. NVIDIA (NVML) and Windows PDH still apply when ADL is absent.

### Added

- Automatic administrator request: when RASTI BOOST starts without administrator rights and `auto_elevate` is on (default), it asks Windows once (UAC prompt) and restarts itself elevated, so FPS works without right-clicking "Run as administrator". If the prompt is declined the app still runs with the remaining metrics. A one-click "Restart as administrator" button is shown on the OSD page when the app is not elevated, and the option is in Settings → Updates and permissions.

### Tested

- `cargo test -p rasti-core`: 62 passed, 0 failed; live checks passed: ping reply, ADL sample on AMD Radeon RX 580 (usage, 37 °C, clock, fan).
- `npm run build` and `cargo check -p rasti-boost`: passed.

### Not tested

- The elevated FPS trace could not be run here (no interactive UAC approval during the build), so real in-game FPS is unverified.
- CPU temperature is unavailable on this machine: the ACPI thermal zone is not exposed by Windows on this hardware/driver. It stays N/A.

## 0.2.1 — 2026-12-31

### Added

- Built-in auto-update (`src-tauri/src/updater.rs`): checks the latest GitHub release of RASTI BOOST, downloads the NSIS installer and `SHA256SUMS.txt`, verifies the file with SHA-256, then runs the installer silently. Uses only Windows APIs (WinHTTP and CNG/BCrypt); no external updater and no new dependency.
- Settings → Automatic updates: toggle auto-update and a "Check for updates" button with status text.
- Update banner under the header when a new version is available, with "Install update" and "Later" buttons.
- Startup check runs silently in the background when auto-update is on; network errors are ignored.

### Notes

- The silent installer closes the app, installs the new version and does not reopen it; the user opens RASTI BOOST again from the shortcut.
- The download is accepted only from `github.com` / `*.githubusercontent.com` and only after the SHA-256 check passes.

### Tested

- `cargo test -p rasti-core`: 62 passed, 0 failed.
- `cargo test -p rasti-boost`: updater unit tests passed, plus the ignored live check `live_github_check_and_checksum` (GitHub API, redirect download of SHA256SUMS.txt and BCrypt SHA-256 of the installer).
- `npm run build` (`tsc --noEmit && vite build`): passed.
- `cargo check -p rasti-boost`: passed.

## 0.2.0 — 2026-12-31

### Added

- Built-in FPS engine (`crates/rasti-core/src/fps_monitor.rs`): reads Windows ETW present events of DXGI (Direct3D 10/11/12) and Direct3D 9 passively, with no RTSS, no PresentMon and no DLL injection. Reports FPS, frame time and 1% low. Requires an elevated process; the UI explains when it is unavailable.
- Custom in-game OSD overlay window with all metrics: FPS, frame time, 1% low, CPU usage, CPU clock, CPU temperature, GPU usage, GPU temperature, GPU clock, VRAM, GPU fan speed, RAM usage, network ping and clock. FPS is on by default.
- GPU sensors through NVIDIA's system `nvml.dll` (temperature, fan, utilisation, VRAM, clock) with Windows PDH fallback for other GPUs.
- Boost Now hotkey (Ctrl+Alt+B) and Dashboard button: applies the approved plan immediately and switches to the High performance power plan.
- Network ping measurement (ICMP echo) for the OSD.
- Smart Cleaner page and engine module: scans and safely removes temp files, browser caches, crash dumps, WER reports and shader caches older than one hour.
- Graphics Tips page with hardware-aware advice.
- Shared profiles: export a profile to a JSON file and import one from another user.
- Cloud folder sync: export/import config, profiles and games through any folder synced by OneDrive / Google Drive / Dropbox.
- Share session and benchmark reports (copy, Telegram, Discord).
- GPU driver version/date in Settings, with an old-driver notice (over 365 days).
- Portable mode indicator in Settings.

### Changed

- Removed the RTSS shared-memory reader and PresentMon path setting; no external tool is required.
- Engine defaults to OSD enabled.
- Fixed the remaining review issues and added game detection improvements (see 0.1.1 fixes included here).

### Tested

- `cargo test -p rasti-core`: **62 passed, 0 failed**.
- `npm run build` (`tsc --noEmit && vite build`): passed.
- `cargo check -p rasti-boost`: passed.

### Known limitations

- FPS capture needs administrator rights (ETW trace session); Vulkan/OpenGL-only games are not measured.
- GPU temperature and fan speed need an NVIDIA GPU with `nvml.dll`; other GPUs show N/A for those rows, and system/CPU fan speed is not exposed by Windows.
- Installers and binaries are not code-signed.

---

## 0.1.0 — 2026-12-25

### Added

- Automatic, reversible Windows power-plan switching (`crates/rasti-core/src/power_plan.rs`): stores the previous scheme GUID in `data/power_plan.restore`, switches to `High performance` when a game session starts in non-Safe mode, and restores the previous scheme on game exit and on next startup if a previous session crashed.
- Portable mode: `portable.flag` next to the executable redirects data, SQLite, and WebView2 cache to `<exe_dir>\data`.
- Local WebView2 user-data directory under the application data dir (`D:\RastiBoost\data\webview2\EBWebView` by default).
- Real WiX 3.14.1 MSI installer (`RastiBoost-x64.msi`) for per-user x64 installs to `D:\RastiBoost`, with Desktop/Start Menu shortcuts and data-preserving uninstall.
- NSIS installer (`RastiBoost-Setup-x64.exe`), portable ZIP/folder, release documentation, test reports, raw benchmark CSV/JSON, and academic paper.
- WebView2 hardening arguments in `src-tauri/tauri.conf.json`: `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--disable-sync`, `--no-pings`, `--disable-breakpad`, and host-resolver rules mapping external hosts to `~NOTFOUND`.

### Fixed

- Release build previously lacked the `custom-protocol` feature and therefore attempted to load `http://127.0.0.1:5173` instead of embedded `dist/` assets. The feature is now enabled by default in `src-tauri/Cargo.toml`.
- `WebView2Loader.dll` is included beside the executable in all delivery formats.
- WebView2 background networking flags were hardened in `tauri.conf.json` to block Chromium-stack background requests and external DNS resolution. However, longer observation showed that the WebView2 Runtime main browser process still opens 2 persistent HTTPS connections to Microsoft Azure endpoints after about 9 seconds (consistent with WebView2's own diagnostic data collection, which is outside Chromium's network stack). The release documentation reports this limitation honestly and does not claim zero network connections.
- `tracing-subscriber` removed from the shell's direct dependencies (unused).

### Tested

- `cargo test -p rasti-core`: **53 passed, 0 failed**.
- `npm run build` (`tsc --noEmit && vite build`): passed.
- Release binary has PE subsystem `WINDOWS_GUI` (no console window).
- NSIS install/uninstall, MSI install/uninstall, and portable launch tested on Windows 11 Pro x64.
- `SCRAPSCRAP` benchmark: 3 rounds before, 3 rounds after, 6 samples per round; power plan auto-switched and restored in every round.
- 44 raw rows saved in `Testing/Performance-Benchmark.csv`.

### Known limitations

- WebView2 Runtime opens 2 persistent outbound HTTPS connections to Microsoft Azure endpoints after ~9 seconds; strict zero-network operation is not achieved (see `Testing/Offline-Test-Report.txt`).
- FPS, 1% Low FPS, and frame time were not measured (no frame-capture source connected).
- Installers and binaries are not code-signed.
- WebView2 Evergreen Runtime is a prerequisite and is not bundled.
- Live game test exercised automatic power-plan switching only, because the default configuration has `auto_optimize=false`; automatic process-priority lowering was not end-to-end tested in a game session.
- No RAM reduction was observed in the benchmark; free RAM decreased by 587.07 MB on average in the after phase.
- Warm-idle app process tree measured about 403.4 MB working set and 8.59% of total CPU on the 4-thread test machine.
- Safe and Advanced modes and manual UI actions were not individually tested.

---

Release page: <https://github.com/Mehdi138iimm/Rasti-Boost/releases/tag/v0.1.0>
