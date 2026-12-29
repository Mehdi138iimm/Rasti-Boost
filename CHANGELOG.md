# Changelog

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
