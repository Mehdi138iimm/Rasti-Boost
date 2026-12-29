# RASTI BOOST — Development Guide

## Architecture at a glance

```
┌────────────────────────── React UI (src/) ──────────────────────────┐
│ pages/*  ──► store/useAppStore (zustand) ──► services/api.ts (IPC)  │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │  invoke(cmd, args) / events
┌───────────────────────────── src-tauri (shell) ─────────────────────┐
│ lib.rs  : #[tauri::command] handlers (thin, validating)             │
│ tray.rs : system tray menu                                          │
│ monitor loop thread: engine.tick() every monitoring_interval_ms     │
│ emits "snapshot" + "game-event" to the webview                      │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │
┌────────────────────────── crates/rasti-core ────────────────────────┐
│ engine.rs            orchestration, sessions, plans, history        │
│ process_manager.rs   ToolHelp32 enumeration + CPU% accounting       │
│ process_classifier.rs / process_protection.rs   rules              │
│ cpu_optimizer.rs     plan builder for Safe/Balanced/Advanced        │
│ ram_manager.rs       sliding-window leak heuristics                 │
│ overlay_detector.rs  overlay registry + detection                   │
│ game_detector.rs     library / known names / path heuristics        │
│ restoration_engine.rs journal-first apply + PID-safe restore        │
│ power_plan.rs        reversible power-plan switch + auto-restore    │
│ telemetry.rs         PDH (GPU, thermal) + system counters           │
│ database.rs          SQLite schema + CRUD                           │
│ configuration.rs     data dir resolution, atomic config.json        │
│ security.rs          input validation                               │
│ winapi.rs            raw Windows bindings                           │
│ types.rs             shared serde types (mirrored in src/types.ts)  │
└─────────────────────────────────────────────────────────────────────┘
```

Design rules:

1. **`rasti-core` never depends on Tauri.** It can be unit-tested and reused from a CLI.
2. **`src-tauri` is a thin shell.** Commands validate arguments and delegate to `Engine`; no business logic lives there.
3. **`src/types.ts` mirrors `crates/rasti-core/src/types.rs` 1:1** (snake_case, no renames). When you change a Rust type, update the TypeScript type in the same commit.
4. **Every mutating action goes through the journal first.** Never call `SetPriorityClass` directly from a command.

## Prerequisites

- Node.js 20+ and npm
- Rust stable (1.80+). On this machine: `D:\rustiboost\.tools\rustup` (RUSTUP_HOME) and `D:\rustiboost\.tools\cargo` (CARGO_HOME).
- A linker:
  - **MSVC Build Tools** (recommended, produces the official installer), or
  - the portable **llvm-mingw** toolchain at `D:\rustiboost\.tools\llvm-mingw` with the `x86_64-pc-windows-gnullvm` target (configured in `.cargo/config.toml`).

### Environment used for the drive-D-only setup

```bash
export RUSTUP_HOME="D:/rustiboost/.tools/rustup"
export CARGO_HOME="D:/rustiboost/.tools/cargo"
export PATH="/d/rustiboost/.tools/cargo/bin:/d/rustiboost/.tools/ccbin:$PATH"
export TMP="D:/rustiboost/.tools/tmp" TEMP="D:/rustiboost/.tools/tmp"
```

> The plain `x86_64-pc-windows-gnu` target crashed at startup with this portable toolchain
> (`STATUS_ACCESS_VIOLATION`). `x86_64-pc-windows-gnullvm` works and is what `.cargo/config.toml` selects.
> `ccbin` holds `dlltool.exe` + LLVM DLLs needed by `cc-rs` when building bundled SQLite.

## Common commands

```bash
# UI
npm install
npm run dev          # Vite dev server on http://127.0.0.1:5173 (browser preview uses src/services/mock.ts)
npm run typecheck    # tsc --noEmit
npm run build        # typecheck + production bundle into dist/

# Rust
cargo check -p rasti-core
cargo test  -p rasti-core          # 53 unit tests
cargo build -p rasti-boost         # debug binary (uses .cargo/config.toml target)
cargo build -p rasti-boost --release

# Icons (dependency-free generator)
node scripts/gen-icons.mjs
```

Running the app in development: `cargo build -p rasti-boost && ./target/x86_64-pc-windows-gnullvm/debug/RastiBoost.exe`
(it loads the UI from `dist/`, so run `npm run build` first), or with the Tauri CLI: `cargo tauri dev`.

## Key flows

### Monitoring tick (`Engine::tick`)

1. Enumerate processes (ToolHelp32) and compute CPU% from kernel+user time deltas divided by wall time and core count.
2. Read telemetry (CPU total/per-core, memory, GPU via PDH, disk/network rates).
3. Detect overlays and running games; advance the game state machine (`detected → session started → ended`).
4. Feed the RAM monitor (sliding window, leak heuristic).
5. Append a `HistoryPoint` to the in-memory ring buffer (300 points) and accumulate the active benchmark / session.
6. Cache the `Snapshot`; the Tauri loop serializes it and emits `"snapshot"`.

### Apply plan (`Engine::apply_plan`)

1. Re-validate each item: PID sanity (`security::validate_pid`), protection re-check against the *current* classification, target approval.
2. For `LowerPriority`: `restoration_engine::apply_priority_change` writes a journal row (`changes` table) **before** calling `SetPriorityClass`, and rolls the row back if the API call fails. `REALTIME` is rejected by `validate_priority`.
3. For `CloseOverlay`: only for overlays whose `supported_actions` include `graceful_close`, and only after the UI confirmation dialog.
4. Results are returned per item and logged.

### Restore (`Engine::restore_all` / `restoration_engine::restore_change`)

- Looks up the journal row, opens the PID, compares the process **creation time** with the one recorded at apply time. A mismatch means the PID was reused → status `identity_mismatch`, nothing is written.
- If the current value differs from the value we applied, the user (or another tool) changed it → status `changed_externally`, nothing is overwritten.
- Otherwise the original value is written back and the row is marked restored.
- `Engine::new()` calls `restore_all_pending()` at startup, so a crash or power loss never leaves changes behind.
- A session ending (game closed) restores the changes that belong to that session.

### Power plan (`power_plan.rs`)

- When a game session starts in any mode other than `Safe`, `Engine::begin_session` persists the current scheme GUID to `data/power_plan.restore` and switches to `High performance` via `powercfg.exe` (launched with `CREATE_NO_WINDOW`).
- When the game exits, the stored GUID is written back and the restore file is removed.
- `Engine::new()` restores any leftover `power_plan.restore` at startup, so a previous crash does not leave the high-performance plan active.
- If the user has removed the `High performance` plan or `powercfg.exe` fails, the switch fails without crashing the session; the previous plan stays active and the error is logged.

### Modes

| Mode | Plan contents |
| --- | --- |
| Safe | empty — monitoring and warnings only |
| Balanced | `LowerPriority` for approved background apps + overlays selected in the profile with `lower_priority` |
| Advanced | same as Balanced + overlay closing when `close_when_gaming` is set + manual per-process actions |

Plans are capped at 24 items and never include protected processes, games, system services or unknown processes.

## Data model (SQLite)

Tables: `settings`, `profiles`, `games`, `sessions`, `changes`, `logs`, `benchmarks`, `benchmark_samples` (see `database.rs::migrate`).
Logs are bounded to the newest 2000 rows.

## Adding a feature — checklist

1. Add/extend types in `crates/rasti-core/src/types.rs` **and** `src/types.ts`.
2. Implement logic in a `rasti-core` module with unit tests (`#[cfg(test)] mod tests`).
3. Expose it through a `#[tauri::command]` in `src-tauri/src/lib.rs` (validate inputs with `security.rs`).
4. Add a method to `src/services/api.ts` (+ `mockInvoke` branch in `src/services/mock.ts` so browser preview still works).
5. Add translation keys to **both** `fa` and `en` in `src/i18n/index.tsx` (the UI never hardcodes user-facing text).
6. Build a page/component in `src/pages` or `src/components`.

## UI conventions

- Tailwind 4 with theme tokens defined in `src/styles.css` (`ink-*`, `neon-*`, `violet-*`, `good/warn/bad`).
- RTL-first: use logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`). Put numeric/Latin values in `.ltr` containers.
- Font: bundled Vazirmatn (woff2) — no network access at runtime.
- Charts: Recharts inside an `.ltr` wrapper.
- All user-facing strings go through `useI18n().t(key)`.
- Shared primitives live in `src/components/ui.tsx` (Card, Button, Badge, Toggle, Ring, Sparkline, Modal, Tabs, …).

## Security rules (non-negotiable)

- Never call `SetPriorityClass(..., REALTIME_PRIORITY_CLASS)` — `security::validate_priority` and `winapi::set_priority` both reject it.
- Never terminate PID 0, PID 4, the app's own process, or any protected process.
- Never touch games, anti-cheat processes, or launchers.
- Validate every path is an existing `.exe` before persisting it.
- Journal before mutate; never restore without the creation-time identity check.

## Known gaps / next steps

- FPS capture requires an external PresentMon executable; the `BenchmarkSample.fps_*` fields are `None` until then.
- The 0.1.0 NSIS and MSI installers were produced from `installer/RastiBoost.nsi` (makensis 3.x) and `installer/RastiBoost.wxs` (WiX 3.14.1); `cargo tauri build` (Tauri CLI) is an alternative that was not used for this release. The gnullvm release binary is emitted as `rasti-boost.exe` and renamed to `RastiBoost.exe` by the installers.
- Overlay toggling is limited to what Windows allows from outside the vendor app (documented per overlay).
