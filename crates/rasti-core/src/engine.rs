//! The RASTI BOOST engine: ties monitoring, classification, optimisation,
//! restoration and benchmarking together. The Tauri layer is a thin shell
//! around this type.

use crate::benchmark_engine::{self, BenchmarkState};
use crate::configuration;
use crate::cpu_optimizer;
use crate::database::{now_ts, Database};
use crate::game_detector::{self, GameCandidate};
use crate::overlay_detector;
use crate::power_plan;
use crate::process_manager::{self, ProcessEnumerator};
use crate::ram_manager::{MemoryInsight, RamMonitor};
use crate::restoration_engine::{self, RestoreOutcome};
use crate::security;
use crate::telemetry::Telemetry;
use crate::types::*;
use crate::winapi;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex, RwLock};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryPoint {
    pub ts: i64,
    pub cpu: f32,
    pub ram: f32,
    pub gpu: Option<f32>,
    pub disk_read: f64,
    pub disk_write: f64,
    pub net_rx: f64,
    pub net_tx: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreResult {
    pub change: ChangeRecord,
    pub status: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameSessionEvent {
    pub kind: String, // "started" | "ended"
    pub game_name: String,
    pub message: String,
}

struct SessionState {
    id: i64,
    game_name: String,
    mode: OptimizationMode,
    started_at: i64,
    cpu_samples: Vec<f32>,
    ram_samples: Vec<f32>,
    gpu_samples: Vec<f32>,
    actions_applied: i64,
    restored: i64,
}

struct Inner {
    enumerator: ProcessEnumerator,
    telemetry: Telemetry,
    ram: RamMonitor,
    processes: Vec<ProcessInfo>,
    overlays: Vec<OverlayInfo>,
    insights: Vec<MemoryInsight>,
    monitoring: bool,
    active_game: Option<ActiveGame>,
    session: Option<SessionState>,
    pending_plan: Vec<PlanItem>,
    history: VecDeque<HistoryPoint>,
    last_tick: i64,
    benchmark: Option<BenchmarkState>,
    events: Vec<GameSessionEvent>,
    last_snapshot: Option<Snapshot>,
}

pub struct Engine {
    pub db: Arc<Database>,
    config: RwLock<AppConfig>,
    inner: Mutex<Inner>,
}

impl Engine {
    pub fn new() -> Result<Arc<Self>, String> {
        let db = Arc::new(Database::open(&configuration::db_path())?);
        let cfg = configuration::load();

        // Crash recovery: any journal entry left pending from a previous run
        // (crash, power loss, killed process) is restored right away.
        let pending = db.pending_changes();
        if !pending.is_empty() {
            tracing::info!("crash recovery: restoring {} pending change(s)", pending.len());
            let results = restoration_engine::restore_all_pending(&db);
            for (change, outcome) in &results {
                db.log(
                    "recovery",
                    &change.process_name,
                    &format!("startup recovery: {}", outcome.detail()),
                    outcome.status_key(),
                );
            }
        }

        if let Ok(Some(prev)) = power_plan::restore_previous() {
            db.log(
                "recovery",
                "power_plan",
                &format!("startup recovery restored power scheme {prev}"),
                "restored",
            );
        }

        let inner = Inner {
            enumerator: ProcessEnumerator::new(),
            telemetry: Telemetry::new(),
            ram: RamMonitor::new(240),
            processes: Vec::new(),
            overlays: Vec::new(),
            insights: Vec::new(),
            monitoring: true,
            active_game: None,
            session: None,
            pending_plan: Vec::new(),
            history: VecDeque::with_capacity(240),
            last_tick: 0,
            benchmark: None,
            events: Vec::new(),
            last_snapshot: None,
        };

        Ok(Arc::new(Self {
            db,
            config: RwLock::new(cfg),
            inner: Mutex::new(inner),
        }))
    }

    // ------------------------------------------------------------------
    // Config
    // ------------------------------------------------------------------

    pub fn config(&self) -> AppConfig {
        self.config.read().map(|c| c.clone()).unwrap_or_default()
    }

    pub fn update_config(&self, mut cfg: AppConfig) -> Result<AppConfig, String> {
        let previous = self.config();
        configuration::sanitise(&mut cfg);
        if cfg.autostart != previous.autostart {
            if cfg.autostart {
                let exe = std::env::current_exe().map_err(|e| e.to_string())?;
                winapi::autostart_set(&exe.to_string_lossy())?;
            } else {
                winapi::autostart_clear()?;
            }
        }
        configuration::save(&cfg)?;
        if let Ok(mut guard) = self.config.write() {
            *guard = cfg.clone();
        }
        // Changing thresholds/targets invalidates a pending plan.
        if let Ok(mut inner) = self.inner.lock() {
            inner.pending_plan.clear();
        }
        Ok(cfg)
    }

    // ------------------------------------------------------------------
    // Monitoring loop
    // ------------------------------------------------------------------

    pub fn is_monitoring(&self) -> bool {
        self.inner.lock().map(|i| i.monitoring).unwrap_or(false)
    }

    pub fn set_monitoring(&self, on: bool) -> bool {
        if let Ok(mut inner) = self.inner.lock() {
            inner.monitoring = on;
            if !on {
                inner.pending_plan.clear();
            }
        }
        on
    }

    /// One monitoring cycle. Returns a full snapshot for the UI.
    pub fn tick(&self) -> Snapshot {
        let cfg = self.config();
        let mut inner = match self.inner.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };

        let ts = now_ts();
        let games = self.db.list_games();
        let registered_names: Vec<String> = games.iter().map(|g| g.exe_name.clone()).collect();
        let overlay_names = overlay_detector::all_overlay_process_names();

        let processes = inner
            .enumerator
            .refresh(&overlay_names, &registered_names, &cfg.allowlist);

        let (cpu, memory, gpu, disk, network) = {
            let Inner { telemetry, enumerator, .. } = &mut *inner;
            telemetry.refresh(enumerator.system())
        };

        // Overlay status
        let running: Vec<(u32, String, f32, u64)> = processes
            .iter()
            .filter(|p| p.category == ProcessCategory::Overlay)
            .map(|p| (p.pid, p.name.clone(), p.cpu_usage, p.memory_bytes))
            .collect();
        inner.overlays = overlay_detector::detect(&running, &cfg.overlay_prefs);

        // Memory insights (leak detection)
        inner.insights = inner.ram.observe(&processes, ts);

        // Keep the latest snapshot available before running game detection so
        // begin_session builds its optimization plan from fresh data.
        inner.processes = processes.clone();
        inner.last_tick = ts;

        // Game detection + automatic workflow
        if inner.monitoring && cfg.auto_detect_games {
            Self::advance_game_state(&mut inner, &cfg, &processes, &games, &mut self.db.clone());
        }

        // Accumulate session + benchmark statistics
        if let Some(session) = inner.session.as_mut() {
            session.cpu_samples.push(cpu.usage_percent);
            session.ram_samples.push(memory.percent);
            if let Some(g) = gpu.as_ref().and_then(|g| g.usage_percent) {
                session.gpu_samples.push(g);
            }
            if session.cpu_samples.len() > 7200 {
                session.cpu_samples.drain(0..1800);
                session.ram_samples.drain(0..1800);
            }
        }
        if let Some(bench) = inner.benchmark.as_mut() {
            let bg: Vec<&ProcessInfo> = processes
                .iter()
                .filter(|p| !p.protection.protected && p.category != ProcessCategory::Game && p.category != ProcessCategory::EssentialWindows)
                .collect();
            bench.push_sample(BenchmarkSample {
                ts,
                cpu_percent: cpu.usage_percent,
                ram_percent: memory.percent,
                gpu_percent: gpu.as_ref().and_then(|g| g.usage_percent),
                gpu_mem_bytes: gpu.as_ref().and_then(|g| g.dedicated_bytes),
                fps_avg: None,
                fps_low_1: None,
                frame_time_ms: None,
                background_processes: bg.len(),
                background_cpu_percent: bg.iter().map(|p| p.cpu_usage).sum(),
            });
        }

        // History for graphs (keep ~4 minutes at 1s cadence)
        inner.history.push_back(HistoryPoint {
            ts,
            cpu: cpu.usage_percent,
            ram: memory.percent,
            gpu: gpu.as_ref().and_then(|g| g.usage_percent),
            disk_read: disk.read_bytes_per_sec,
            disk_write: disk.write_bytes_per_sec,
            net_rx: network.rx_bytes_per_sec,
            net_tx: network.tx_bytes_per_sec,
        });
        while inner.history.len() > 300 {
            inner.history.pop_front();
        }

        // Summary
        let counts = process_manager::counts(&processes);
        let mut by_cpu = processes.clone();
        process_manager::sort_by_cpu(&mut by_cpu);
        let top_cpu: Vec<ProcessBrief> = by_cpu
            .iter()
            .take(5)
            .map(|p| ProcessBrief {
                pid: p.pid,
                name: p.name.clone(),
                cpu_usage: p.cpu_usage,
                memory_bytes: p.memory_bytes,
            })
            .collect();
        let mut by_mem = processes.clone();
        process_manager::sort_by_memory(&mut by_mem);
        let top_memory: Vec<ProcessBrief> = by_mem
            .iter()
            .take(5)
            .map(|p| ProcessBrief {
                pid: p.pid,
                name: p.name.clone(),
                cpu_usage: p.cpu_usage,
                memory_bytes: p.memory_bytes,
            })
            .collect();

        let self_pid = std::process::id();
        let app_self = processes
            .iter()
            .find(|p| p.pid == self_pid)
            .map(|p| ProcessBrief {
                pid: p.pid,
                name: p.name.clone(),
                cpu_usage: p.cpu_usage,
                memory_bytes: p.memory_bytes,
            });

        let summary = SystemSummary {
            hostname: sysinfo::System::host_name().unwrap_or_else(|_| "Windows".into()),
            os_name: sysinfo::System::long_os_version().unwrap_or_else(|_| "Windows".into()),
            os_version: sysinfo::System::os_version().unwrap_or_default(),
            uptime_secs: sysinfo::System::uptime().unwrap_or(0),
            process_counts: counts,
            top_cpu,
            top_memory,
            elevated: winapi::is_elevated(),
        };

        let session_info = inner.session.as_ref().map(|s| SessionInfo {
            id: s.id,
            game_name: s.game_name.clone(),
            mode: s.mode,
            started_at: s.started_at,
            actions_applied: s.actions_applied as usize,
            restored_count: s.restored as usize,
        });

        let snapshot = Snapshot {
            ts,
            cpu,
            memory,
            gpu,
            disk,
            network,
            processes,
            summary,
            monitoring: inner.monitoring,
            mode: cfg.mode,
            active_game: inner.active_game.clone(),
            session: session_info,
            pending_plan: inner.pending_plan.clone(),
            app_self,
        };
        inner.last_snapshot = Some(snapshot.clone());
        snapshot
    }

    /// Last snapshot produced by the monitoring loop (no refresh).
    pub fn cached_snapshot(&self) -> Option<Snapshot> {
        let mode = self.config().mode;
        self.inner.lock().ok().and_then(|i| {
            i.last_snapshot.clone().map(|mut s| {
                // The cached snapshot may predate a monitoring/mode toggle, so the
                // live flags always win over the values captured during tick().
                s.monitoring = i.monitoring;
                s.mode = mode;
                s.pending_plan = i.pending_plan.clone();
                s
            })
        })
    }

    /// Detect game launch/exit and drive the optimisation workflow.
    fn advance_game_state(
        inner: &mut Inner,
        cfg: &AppConfig,
        processes: &[ProcessInfo],
        games: &[GameEntry],
        db: &mut Arc<Database>,
    ) {
        let candidates = game_detector::detect_running_games(processes, games);

        // 1. Active game exited?
        if let Some(active) = inner.active_game.clone() {
            let still_running = candidates
                .iter()
                .any(|c| c.exe_name.eq_ignore_ascii_case(&active.exe_name) && c.pid == active.pid);
            if !still_running {
                let restored = restoration_engine::restore_all_pending(db);
                if let Ok(Some(prev)) = power_plan::restore_previous() {
                    db.log(
                        "power_plan",
                        &active.name,
                        &format!("restored power scheme {prev}"),
                        "restored",
                    );
                }
                let restored_count = restored
                    .iter()
                    .filter(|(_, o)| matches!(o, RestoreOutcome::Restored))
                    .count() as i64;

                if let Some(session) = inner.session.take() {
                    let avg_cpu = mean(&session.cpu_samples);
                    let peak_cpu = max_of(&session.cpu_samples);
                    let avg_ram = mean(&session.ram_samples);
                    let peak_ram = max_of(&session.ram_samples);
                    let avg_gpu = if session.gpu_samples.is_empty() {
                        None
                    } else {
                        Some(mean(&session.gpu_samples))
                    };
                    let _ = db.finish_session(
                        session.id,
                        avg_cpu,
                        peak_cpu,
                        avg_ram,
                        peak_ram,
                        avg_gpu,
                        session.actions_applied,
                        restored_count,
                    );
                }
                db.log(
                    "session",
                    &active.name,
                    &format!("game closed; restored {} change(s)", restored_count),
                    "ended",
                );
                inner.events.push(GameSessionEvent {
                    kind: "ended".into(),
                    game_name: active.name.clone(),
                    message: format!("Game closed. {} temporary change(s) restored.", restored_count),
                });
                inner.active_game = None;
                inner.pending_plan.clear();
                return;
            }
        }

        // 2. New game started?
        if inner.active_game.is_none() {
            if let Some(cand) = game_detector::pick_active(&candidates) {
                Self::begin_session(inner, cfg, cand, db);
            }
        }
    }

    fn begin_session(inner: &mut Inner, cfg: &AppConfig, cand: GameCandidate, db: &mut Arc<Database>) {
        let profile = match cand.game_id {
            Some(gid) => db
                .get_game(gid)
                .and_then(|g| g.profile_id)
                .and_then(|pid| db.get_profile(pid))
                .or_else(|| db.default_profile()),
            None => db.default_profile(),
        };

        let mode = profile.as_ref().map(|p| p.mode).unwrap_or(cfg.mode);
        let mut targets = profile
            .as_ref()
            .map(|p| p.targets.clone())
            .unwrap_or_default();
        if targets.is_empty() {
            targets = cfg.approved_targets.clone();
        }
        let overlay_ids: Vec<String> = profile
            .as_ref()
            .map(|p| p.overlays.clone())
            .unwrap_or_default();

        let session_id = db
            .start_session(cand.game_id, &cand.name, mode)
            .unwrap_or(0);
        if let Some(gid) = cand.game_id {
            let _ = db.note_game_launch(gid);
        }

        let plan = Self::build_plan_inner(mode, &inner.processes, &targets, &overlay_ids, &cfg.overlay_prefs);

        let active = ActiveGame {
            game_id: cand.game_id,
            name: cand.name.clone(),
            exe_name: cand.exe_name.clone(),
            exe_path: cand.exe_path.clone(),
            pid: cand.pid,
            detected_at: now_ts(),
            source: cand.source.clone(),
            profile_id: profile.as_ref().map(|p| p.id),
            profile_name: profile.as_ref().map(|p| p.name.clone()),
        };

        db.log(
            "session",
            &cand.name,
            &format!(
                "game detected ({}), mode={}, profile={}",
                cand.source,
                mode.key(),
                profile.as_ref().map(|p| p.name.as_str()).unwrap_or("default")
            ),
            "started",
        );
        inner.events.push(GameSessionEvent {
            kind: "started".into(),
            game_name: cand.name.clone(),
            message: format!("{} detected. Mode: {}.", cand.name, mode.key()),
        });

        inner.session = Some(SessionState {
            id: session_id,
            game_name: cand.name.clone(),
            mode,
            started_at: now_ts(),
            cpu_samples: Vec::new(),
            ram_samples: Vec::new(),
            gpu_samples: Vec::new(),
            actions_applied: 0,
            restored: 0,
        });
        inner.active_game = Some(active);
        inner.pending_plan = plan.clone();

        // Auto-apply only when the user allowed it and no manual approval is required.
        // Never auto-apply items marked `approved: false` (e.g. closing an overlay).
        if mode != OptimizationMode::Safe {
            match power_plan::activate_high_performance() {
                Ok(Some(prev)) => {
                    db.log(
                        "power_plan",
                        &cand.name,
                        &format!("switched power scheme from {prev} to High performance"),
                        "applied",
                    );
                }
                Ok(None) => {}
                Err(e) => {
                    db.log("power_plan", &cand.name, &e, "skipped");
                }
            }
        }
        if cfg.auto_optimize && !cfg.require_approval && mode != OptimizationMode::Safe {
            let (auto_items, deferred_items): (Vec<PlanItem>, Vec<PlanItem>) =
                plan.into_iter().partition(|p| p.approved);
            if !auto_items.is_empty() {
                let results = Self::apply_plan_inner(inner, &auto_items, session_id, db);
                let ok = results.iter().filter(|r| r.success).count();
                if let Some(s) = inner.session.as_mut() {
                    s.actions_applied = ok as i64;
                }
            }
            inner.pending_plan = deferred_items;
        }
    }

    fn build_plan_inner(
        mode: OptimizationMode,
        processes: &[ProcessInfo],
        targets: &[String],
        overlay_ids: &[String],
        overlay_prefs: &std::collections::BTreeMap<String, OverlayPrefs>,
    ) -> Vec<PlanItem> {
        // Overlay handling: only overlays that are enabled in the profile AND
        // enabled in preferences, and only those whose process names we know.
        let managed_names: Vec<String> = overlay_detector::registry()
            .iter()
            .filter(|def| overlay_ids.iter().any(|id| id == def.id))
            .filter(|def| overlay_prefs.get(def.id).map(|p| p.manage).unwrap_or(true))
            .flat_map(|def| def.processes.iter().map(|p| p.to_string()))
            .collect();
        let close_names: Vec<String> = overlay_detector::registry()
            .iter()
            .filter(|def| overlay_ids.iter().any(|id| id == def.id))
            .filter(|def| overlay_prefs.get(def.id).map(|p| p.close_when_gaming).unwrap_or(false))
            .flat_map(|def| def.processes.iter().map(|p| p.to_string()))
            .collect();

        // Re-run with the managed overlay names included.
        let mut plan = cpu_optimizer::build_plan(mode, processes, targets, overlay_ids, &managed_names);
        plan.extend(cpu_optimizer::build_overlay_close_plan(mode, processes, &close_names));
        plan
    }

    /// Build the plan for the current mode without applying it.
    pub fn plan_preview(&self) -> Vec<PlanItem> {
        let cfg = self.config();
        let inner = match self.inner.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        };
        let targets = if cfg.approved_targets.is_empty() { vec![] } else { cfg.approved_targets.clone() };
        let overlay_ids: Vec<String> = cfg
            .overlay_prefs
            .iter()
            .filter(|(_, p)| p.manage)
            .map(|(k, _)| k.clone())
            .collect();
        Self::build_plan_inner(cfg.mode, &inner.processes, &targets, &overlay_ids, &cfg.overlay_prefs)
    }

    /// Apply a plan (the previewed one or a subset confirmed by the user).
    pub fn apply_plan(&self, items: Vec<PlanItem>) -> Vec<ActionResult> {
        let mut inner = match self.inner.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        };
        let session_id = inner.session.as_ref().map(|s| s.id);
        let results = Self::apply_plan_inner(&mut inner, &items, session_id.unwrap_or(0), &mut self.db.clone());
        let ok = results.iter().filter(|r| r.success).count() as i64;
        if let Some(s) = inner.session.as_mut() {
            s.actions_applied += ok;
        }
        inner.pending_plan.clear();
        results
    }

    fn apply_plan_inner(
        inner: &mut Inner,
        items: &[PlanItem],
        session_id: i64,
        db: &mut Arc<Database>,
    ) -> Vec<ActionResult> {
        let mut results = Vec::new();
        for item in items {
            // Defense in depth: re-check protection using the freshest snapshot.
            let live = inner.processes.iter().find(|p| p.pid == item.pid).cloned();
            let Some(p) = live else {
                results.push(ActionResult {
                    pid: item.pid,
                    process_name: item.process_name.clone(),
                    action: item.action,
                    success: false,
                    message: "Process is no longer running.".into(),
                    change_id: None,
                });
                continue;
            };
            if p.protection.protected {
                results.push(ActionResult {
                    pid: item.pid,
                    process_name: item.process_name.clone(),
                    action: item.action,
                    success: false,
                    message: format!("Refused: {}", p.protection.reason_detail),
                    change_id: None,
                });
                continue;
            }

            match item.action {
                ActionKind::LowerPriority => {
                    let target = PriorityClass::from_key(item.to.as_deref().unwrap_or("below_normal"))
                        .unwrap_or(PriorityClass::BelowNormal);
                    let outcome = restoration_engine::apply_priority_change(
                        db,
                        p.pid,
                        &p.name,
                        p.exe_path.as_deref(),
                        p.start_time,
                        target,
                        &format!("session {} ({})", session_id, item.reason_key),
                        if session_id > 0 { Some(session_id) } else { None },
                    );
                    match outcome {
                        Ok(id) => results.push(ActionResult {
                            pid: p.pid,
                            process_name: p.name.clone(),
                            action: item.action,
                            success: true,
                            message: format!("Priority set to {}", target.key()),
                            change_id: Some(id),
                        }),
                        Err(e) => results.push(ActionResult {
                            pid: p.pid,
                            process_name: p.name.clone(),
                            action: item.action,
                            success: false,
                            message: e,
                            change_id: None,
                        }),
                    }
                }
                ActionKind::CloseOverlay => match winapi::terminate(p.pid) {
                    Ok(()) => {
                        db.log("overlay", &p.name, "closed overlay helper (user approved)", "ok");
                        results.push(ActionResult {
                            pid: p.pid,
                            process_name: p.name.clone(),
                            action: item.action,
                            success: true,
                            message: "Overlay helper closed.".into(),
                            change_id: None,
                        });
                    }
                    Err(e) => results.push(ActionResult {
                        pid: p.pid,
                        process_name: p.name.clone(),
                        action: item.action,
                        success: false,
                        message: e,
                        change_id: None,
                    }),
                },
                other => results.push(ActionResult {
                    pid: p.pid,
                    process_name: p.name.clone(),
                    action: other,
                    success: false,
                    message: "Action is not automated by this mode.".into(),
                    change_id: None,
                }),
            }
        }
        results
    }

    /// Restore every pending change.
    pub fn restore_all(&self) -> Vec<RestoreResult> {
        let results = restoration_engine::restore_all_pending(&self.db);
        if let Ok(Some(prev)) = power_plan::restore_previous() {
            self.db.log(
                "power_plan",
                "restore_all",
                &format!("restored power scheme {prev}"),
                "restored",
            );
        }
        if let Ok(mut inner) = self.inner.lock() {
            let restored = results
                .iter()
                .filter(|(_, o)| matches!(o, RestoreOutcome::Restored))
                .count() as i64;
            if let Some(s) = inner.session.as_mut() {
                s.restored += restored;
            }
        }
        results
            .into_iter()
            .map(|(change, outcome)| RestoreResult {
                change,
                status: outcome.status_key().to_string(),
                detail: outcome.detail(),
            })
            .collect()
    }

    // ------------------------------------------------------------------
    // Manual process actions
    // ------------------------------------------------------------------

    pub fn lower_priority(&self, pid: u32) -> ActionResult {
        let pid = match security::validate_pid(pid) {
            Ok(p) => p,
            Err(e) => {
                return ActionResult {
                    pid,
                    process_name: String::new(),
                    action: ActionKind::LowerPriority,
                    success: false,
                    message: e,
                    change_id: None,
                }
            }
        };
        let inner = match self.inner.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        };
        let Some(p) = inner.processes.iter().find(|p| p.pid == pid).cloned() else {
            return ActionResult {
                pid,
                process_name: String::new(),
                action: ActionKind::LowerPriority,
                success: false,
                message: "Process not found in the latest snapshot.".into(),
                change_id: None,
            };
        };
        if p.protection.protected {
            return ActionResult {
                pid,
                process_name: p.name,
                action: ActionKind::LowerPriority,
                success: false,
                message: format!("Protected: {}", p.protection.reason_detail),
                change_id: None,
            };
        }
        if p.is_game_candidate {
            return ActionResult {
                pid,
                process_name: p.name,
                action: ActionKind::LowerPriority,
                success: false,
                message: "Refusing to lower the priority of a running game.".into(),
                change_id: None,
            };
        }
        match restoration_engine::apply_priority_change(
            &self.db,
            p.pid,
            &p.name,
            p.exe_path.as_deref(),
            p.start_time,
            PriorityClass::BelowNormal,
            "manual action from UI",
            None,
        ) {
            Ok(id) => ActionResult {
                pid,
                process_name: p.name,
                action: ActionKind::LowerPriority,
                success: true,
                message: "Priority set to below_normal. It will be restored when you click Restore.".into(),
                change_id: Some(id),
            },
            Err(e) => ActionResult {
                pid,
                process_name: p.name,
                action: ActionKind::LowerPriority,
                success: false,
                message: e,
                change_id: None,
            },
        }
    }

    /// Terminate a process. Only allowed for non-protected processes, never for
    /// the app itself, and always logged.
    pub fn terminate(&self, pid: u32) -> ActionResult {
        let pid = match security::validate_pid(pid) {
            Ok(p) => p,
            Err(e) => {
                return ActionResult {
                    pid,
                    process_name: String::new(),
                    action: ActionKind::TerminateProcess,
                    success: false,
                    message: e,
                    change_id: None,
                }
            }
        };
        let inner = match self.inner.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        };
        let Some(p) = inner.processes.iter().find(|p| p.pid == pid).cloned() else {
            return ActionResult {
                pid,
                process_name: String::new(),
                action: ActionKind::TerminateProcess,
                success: false,
                message: "Process not found in the latest snapshot.".into(),
                change_id: None,
            };
        };
        if p.protection.protected {
            return ActionResult {
                pid,
                process_name: p.name,
                action: ActionKind::TerminateProcess,
                success: false,
                message: format!("Protected: {}", p.protection.reason_detail),
                change_id: None,
            };
        }
        if p.category == ProcessCategory::Unknown && p.exe_path.is_none() {
            return ActionResult {
                pid,
                process_name: p.name,
                action: ActionKind::TerminateProcess,
                success: false,
                message: "Unknown processes are never terminated automatically.".into(),
                change_id: None,
            };
        }
        match winapi::terminate(pid) {
            Ok(()) => {
                self.db.log("terminate", &p.name, "terminated by user request", "ok");
                ActionResult {
                    pid,
                    process_name: p.name,
                    action: ActionKind::TerminateProcess,
                    success: true,
                    message: "Process terminated.".into(),
                    change_id: None,
                }
            }
            Err(e) => {
                self.db.log("terminate", &p.name, &format!("failed: {e}"), "error");
                ActionResult {
                    pid,
                    process_name: p.name,
                    action: ActionKind::TerminateProcess,
                    success: false,
                    message: e,
                    change_id: None,
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // Data accessors
    // ------------------------------------------------------------------

    pub fn snapshot_cache(&self) -> Vec<ProcessInfo> {
        self.inner.lock().map(|i| i.processes.clone()).unwrap_or_default()
    }

    pub fn overlays(&self) -> Vec<OverlayInfo> {
        self.inner.lock().map(|i| i.overlays.clone()).unwrap_or_default()
    }

    pub fn insights(&self) -> Vec<MemoryInsight> {
        self.inner.lock().map(|i| i.insights.clone()).unwrap_or_default()
    }

    pub fn history(&self) -> Vec<HistoryPoint> {
        self.inner
            .lock()
            .map(|i| i.history.iter().cloned().collect())
            .unwrap_or_default()
    }

    pub fn drain_events(&self) -> Vec<GameSessionEvent> {
        self.inner
            .lock()
            .map(|mut i| std::mem::take(&mut i.events))
            .unwrap_or_default()
    }

    // ------------------------------------------------------------------
    // Benchmarks
    // ------------------------------------------------------------------

    pub fn start_benchmark(&self, label: String, game_name: Option<String>) -> Result<(), String> {
        let mut inner = self.inner.lock().map_err(|_| "engine lock poisoned".to_string())?;
        if inner.benchmark.is_some() {
            return Err("A benchmark is already running.".into());
        }
        let mode = self.config().mode;
        inner.benchmark = Some(BenchmarkState::new(
            label,
            mode,
            game_name.or_else(|| inner.active_game.as_ref().map(|g| g.name.clone())),
        ));
        Ok(())
    }

    pub fn stop_benchmark(&self, notes: String) -> Result<BenchmarkRun, String> {
        let mut inner = self.inner.lock().map_err(|_| "engine lock poisoned".to_string())?;
        let state = inner.benchmark.take().ok_or_else(|| "No benchmark is running.".to_string())?;
        let (run, samples) = benchmark_engine::finalise(state, &notes);
        let id = self.db.insert_benchmark(&run, &samples)?;
        let mut run = run;
        run.id = id;
        self.db.log("benchmark", &run.label, &format!("saved run #{} ({} samples)", id, run.sample_count), "ok");
        Ok(run)
    }

    pub fn is_benchmarking(&self) -> bool {
        self.inner.lock().map(|i| i.benchmark.is_some()).unwrap_or(false)
    }

    // ------------------------------------------------------------------
    // Game library
    // ------------------------------------------------------------------

    pub fn add_game(&self, name: String, exe_path: String, profile_id: Option<i64>) -> Result<GameEntry, String> {
        let path = security::validate_path(&exe_path)?;
        let exe_name = std::path::Path::new(&path)
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .ok_or_else(|| "Cannot determine the executable name.".to_string())?;
        let clean_name = security::validate_name(&name).unwrap_or_else(|_| {
            exe_name.trim_end_matches(".exe").to_string()
        });
        let game = self.db.add_game(&clean_name, &path, &exe_name, profile_id, "manual")?;
        self.db.log("library", &clean_name, &format!("registered {}", path), "ok");
        Ok(game)
    }

    pub fn update_game(&self, mut game: GameEntry) -> Result<(), String> {
        game.exe_path = security::validate_path(&game.exe_path)?;
        game.name = security::validate_name(&game.name)?;
        game.exe_name = std::path::Path::new(&game.exe_path)
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| game.exe_name.clone());
        self.db.update_game(&game)
    }

    pub fn delete_game(&self, id: i64) -> Result<(), String> {
        self.db.delete_game(id)
    }

    pub fn games(&self) -> Vec<GameEntry> {
        self.db.list_games()
    }

    // ------------------------------------------------------------------
    // Profiles
    // ------------------------------------------------------------------

    pub fn profiles(&self) -> Vec<GameProfile> {
        self.db.list_profiles()
    }

    pub fn create_profile(&self, p: NewProfile) -> Result<GameProfile, String> {
        let cfg = self.config();
        let mut clean = p;
        clean.name = security::validate_name(&clean.name)?;
        clean.targets = security::validate_targets(&clean.targets, &cfg)?;
        clean.overlays.retain(|o| overlay_detector::by_id(o).is_some());
        self.db.create_profile(&clean)
    }

    pub fn update_profile(&self, mut p: GameProfile) -> Result<(), String> {
        let cfg = self.config();
        p.name = security::validate_name(&p.name)?;
        p.targets = security::validate_targets(&p.targets, &cfg)?;
        p.overlays.retain(|o| overlay_detector::by_id(o).is_some());
        self.db.update_profile(&p)
    }

    pub fn set_default_profile(&self, id: i64) -> Result<(), String> {
        self.db.set_default_profile(id)
    }

    pub fn delete_profile(&self, id: i64) -> Result<(), String> {
        self.db.delete_profile(id)
    }

    pub fn ensure_default_profile(&self) -> GameProfile {
        if let Some(p) = self.db.default_profile() {
            return p;
        }
        let cfg = self.config();
        let created = self
            .db
            .create_profile(&NewProfile {
                name: "Default Balanced".into(),
                mode: OptimizationMode::Balanced,
                targets: cfg.approved_targets.clone(),
                overlays: vec!["discord".into(), "xbox_game_bar".into()],
                auto_apply: true,
                notes: "Automatically created on first launch. Lowers the priority of approved background apps while a game runs.".into(),
            })
            .unwrap_or(GameProfile {
                id: 0,
                name: "Default Balanced".into(),
                mode: OptimizationMode::Balanced,
                targets: vec![],
                overlays: vec![],
                auto_apply: true,
                is_default: true,
                notes: String::new(),
                created_at: now_ts(),
            });
        if created.id > 0 {
            let _ = self.db.set_default_profile(created.id);
        }
        created
    }
}

fn mean(v: &[f32]) -> f32 {
    if v.is_empty() {
        0.0
    } else {
        v.iter().sum::<f32>() / v.len() as f32
    }
}

fn max_of(v: &[f32]) -> f32 {
    v.iter().cloned().fold(0.0f32, f32::max)
}
