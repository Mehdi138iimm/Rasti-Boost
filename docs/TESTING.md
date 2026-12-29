# RASTI BOOST — Testing Guide

## 1. Automated tests (Rust)

```bash
cd rasti-boost
cargo test -p rasti-core
```

53 unit tests, all passing at the time of writing:

> The 0.1.0 release verification results (installers, portable build, offline/network observation, SCRAPSCRAP benchmark and overhead) are stored in [`docs/reports/`](reports/). The checklist in section 3 below lists the manual checks that are **not** automated; items not covered by the 0.1.0 reports were not tested.

| Module | Tests | What is verified |
| --- | --- | --- |
| `process_protection` | 6 | kernel processes, lsass/csrss, anti-cheat, system32 exe, normal app, allowlist precedence |
| `process_classifier` | 8 | known game by name, game by path, overlay detection, updater → background, windowed app → user app, unknown stays unknown, protection propagation |
| `cpu_optimizer` | 7 | Safe mode produces no plan, Balanced only lowers approved targets, unapproved/protected/game processes are skipped, already-lowered processes are skipped, managed overlays are planned without a target-list entry |
| `power_plan` | 2 | parsing `powercfg` output (GUID + scheme name), rejecting invalid GUIDs |
| `ram_manager` | 3 | stable process is not flagged, steadily growing process is flagged, short window is not enough |
| `benchmark_engine` | 5 | sample thresholds, finalisation averages, comparison verdicts (improved / regressed / neutral / insufficient) |
| `restoration_engine` | 5 | journal-first apply, priority round-trip on own process, PID reuse detection, external change is not overwritten, restoring a dead process reports `ProcessGone`, REALTIME refused |
| `database` | 5 | settings round-trip, profiles/games/sessions/changes/logs/benchmarks CRUD |
| `configuration` | 2 | config sanitising clamps, dangerous targets filtered |
| `security` | 4 | rejects kernel PIDs, rejects REALTIME, requires `.exe`, filters targets |
| `overlay_detector` | 2 | detection from running process list, registry lookup |
| `game_detector` | 4 | library match, known name, foreground + game dir, prettify |

> On the portable `llvm-mingw` setup, pass the target explicitly if `.cargo/config.toml` is not used:
> `cargo test -p rasti-core --target x86_64-pc-windows-gnullvm`.

### Frontend checks

```bash
npm run typecheck     # TypeScript strict, no emit
npm run build         # tsc + vite production build
```

## 2. Browser preview (no Rust required)

`npm run dev` and open `http://127.0.0.1:5173`. Outside the Tauri shell, `src/services/api.ts`
routes every command to `src/services/mock.ts`, which serves realistic fake data (16 processes,
overlays, profiles, benchmarks, sessions) and simulates a 1.5 s snapshot loop. This is only a UI
preview harness — it never runs inside the packaged app (`isTauri()` is true there).

## 3. Manual runtime checklist (on Windows)

These checks must be performed on a real Windows machine with the built `RastiBoost.exe`.
They have **not** been automated yet.

### A. Startup and monitoring
- [ ] App starts, shows the dashboard, monitoring is off until "Start monitoring" is pressed.
- [ ] Pressing Start monitoring updates CPU/RAM/GPU/disk/network every 1.5 s.
- [ ] GPU shows a percentage on a machine with a WDDM 2.0+ driver, otherwise `N/A` (never a fake number).
- [ ] Temperature shows `N/A` when the firmware exposes no thermal zone.
- [ ] Closing the window hides it to the tray; tray click restores it; tray "Quit" exits the process.

### B. Process page
- [ ] Table lists real processes with plausible CPU% and RAM values.
- [ ] `System`, `lsass.exe`, `csrss.exe`, `dwm.exe` are marked protected and cannot be lowered or closed.
- [ ] Lowering `notepad.exe` changes its priority to Below normal (verify in Task Manager → Details → right-click columns → Base priority).
- [ ] Closing a test process asks for confirmation and then terminates it.
- [ ] Details dialog shows publisher, signature state, path, threads, parent PID.

### C. Modes and plans
- [ ] Safe mode: CPU Optimizer shows "no actions proposed" and Apply is unavailable.
- [ ] Balanced mode with `chrome.exe` in approved targets: a plan appears while Chrome is running; applying it creates journal rows visible in History → Change journal.
- [ ] Advanced mode additionally allows manual lowering and closing overlays.

### D. Restoration engine
- [ ] After applying a change, pressing "Restore all changes" sets the priority back to Normal; the journal row gets `restored_at` and a green status.
- [ ] Kill `RastiBoost.exe` from Task Manager while a change is active, then start it again: the pending change is restored at startup (check the process priority and the journal).
- [ ] PID-reuse simulation: apply a change, terminate the target process, start a different process that reuses the PID, then restore — the app must report `identity_mismatch` and not touch the new process.
- [ ] Manually change the priority of a managed process after apply, then restore — the app must report `changed_externally` and leave the manual value alone.

### E. Overlays
- [ ] With Discord running, the Discord card shows "Running" with PID and CPU/RAM.
- [ ] Toggling preferences persists across restart.
- [ ] Xbox Game Bar "Open settings" opens `ms-settings:gaming-gamedvr`.
- [ ] Steam overlay card is marked as not manageable and its toggles are disabled.

### F. Games and profiles
- [ ] Registering `cs2.exe` (or any game) makes it appear in the library with its profile selector.
- [ ] Launching a registered game triggers a session: Dashboard shows the active game, profile and session stats.
- [ ] Closing the game ends the session and restores session changes; the session appears in History with duration and averages.
- [ ] Creating, editing, setting default and deleting a profile works; deleting the default profile re-creates a fallback default.

### G. Benchmark
- [ ] Start → play 30+ s → Stop saves a run with `reliable = true` and at least 20 samples.
- [ ] A run shorter than 20 s / 20 samples is marked "too few samples".
- [ ] Comparing two runs shows deltas and a verdict; FPS delta is `N/A` unless PresentMon is configured.

### H. Settings and persistence
- [ ] Language switch (فارسی/English) flips the whole UI direction and text immediately and persists.
- [ ] Thresholds, intervals and toggles persist across restart (`config.json` and SQLite).
- [ ] "Start with Windows" creates/removes `HKCU\...\Run\RastiBoost`.
- [ ] Data is written under `D:\RastiBoost\data` (or `RASTI_DATA_DIR`) — nothing on `C:`.

### I. Self usage
- [ ] With monitoring on and the window visible, RASTI BOOST's own CPU in the header stays in the low single digits on an idle desktop.
