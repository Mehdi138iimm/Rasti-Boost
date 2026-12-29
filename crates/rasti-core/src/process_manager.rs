//! Real-time process enumeration.
//!
//! Enumeration itself uses the ToolHelp32 snapshot API plus per-process
//! accounting (CPU time counters, working set, private commit). `sysinfo` is
//! kept for system-wide CPU / memory / disk / network counters only.
//!
//! Expensive metadata (publisher, Authenticode signature) is cached per
//! executable path so polling stays cheap.

use crate::process_classifier::{classify, is_optimization_eligible, ProcessFacts};
use crate::types::{PriorityClass, ProcessCategory, ProcessInfo};
use crate::winapi;
use std::collections::HashMap;
use std::time::Instant;
use sysinfo::System;

#[derive(Debug, Clone)]
struct FileMeta {
    publisher: Option<String>,
    signed: Option<bool>,
}

/// Previous CPU time counters for one process instance.
#[derive(Debug, Clone, Copy)]
struct CpuSample {
    creation_time: u64,
    kernel: u64,
    user: u64,
}

pub struct ProcessEnumerator {
    sys: System,
    ncpus: usize,
    file_meta: HashMap<String, FileMeta>,
    prev_cpu: HashMap<u32, CpuSample>,
    last_wall: Instant,
}

impl ProcessEnumerator {
    pub fn new() -> Self {
        let mut sys = System::new().expect("failed to initialise the system monitor");
        sys.refresh_cpu_list(sysinfo::CpuRefreshKind::everything());
        sys.refresh_memory();
        let ncpus = sys.cpus().len().max(1);
        Self {
            sys,
            ncpus,
            file_meta: HashMap::new(),
            prev_cpu: HashMap::new(),
            last_wall: Instant::now(),
        }
    }

    pub fn system(&self) -> &System {
        &self.sys
    }

    pub fn ncpus(&self) -> usize {
        self.ncpus
    }

    fn meta_for_path(cache: &mut HashMap<String, FileMeta>, path: &str) -> FileMeta {
        if let Some(m) = cache.get(path) {
            return m.clone();
        }
        let publisher = winapi::file_company_name(path);
        let signed = winapi::verify_signature(path);
        let meta = FileMeta { publisher, signed };
        if cache.len() > 4000 {
            cache.clear();
        }
        cache.insert(path.to_string(), meta.clone());
        meta
    }

    /// Refresh everything and return the classified process list.
    pub fn refresh(
        &mut self,
        overlay_names: &[String],
        registered_games: &[String],
        allowlist: &[String],
    ) -> Vec<ProcessInfo> {
        let now = Instant::now();
        let dt = now.duration_since(self.last_wall).as_secs_f64().max(0.05);
        self.last_wall = now;

        // System-wide CPU / memory counters must be re-read every cycle; sysinfo
        // computes usage from the delta between two consecutive refreshes.
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();

        let window_owners = winapi::window_owner_pids();
        let foreground = winapi::foreground_pid();
        let ncpus = self.ncpus.max(1) as f64;

        let raw = winapi::snapshot_processes();
        let mut out = Vec::with_capacity(raw.len());
        let mut alive: Vec<u32> = Vec::with_capacity(raw.len());

        for rp in raw {
            alive.push(rp.pid);

            let acct = winapi::process_accounting(rp.pid);
            let (creation_time, working_set, private_bytes, cpu_usage) = match acct {
                Some(a) => {
                    let prev = self
                        .prev_cpu
                        .get(&rp.pid)
                        .copied()
                        .filter(|p| p.creation_time == a.creation_time);
                    let cpu = match prev {
                        Some(p) => {
                            let dk = a.kernel_time.saturating_sub(p.kernel);
                            let du = a.user_time.saturating_sub(p.user);
                            let seconds = (dk + du) as f64 / 10_000_000.0;
                            ((seconds / dt) / ncpus * 100.0).clamp(0.0, 100.0) as f32
                        }
                        None => 0.0,
                    };
                    self.prev_cpu.insert(
                        rp.pid,
                        CpuSample {
                            creation_time: a.creation_time,
                            kernel: a.kernel_time,
                            user: a.user_time,
                        },
                    );
                    (a.creation_time, a.working_set, a.private_bytes, cpu)
                }
                None => (0, 0, 0, 0.0),
            };

            let exe_path = winapi::full_image_path(rp.pid);
            let (publisher, signed) = match &exe_path {
                Some(p) => {
                    let m = Self::meta_for_path(&mut self.file_meta, p);
                    (m.publisher, m.signed)
                }
                None => (None, None),
            };

            let has_window = window_owners.contains(&rp.pid);
            let is_foreground = foreground == Some(rp.pid);
            let priority = winapi::get_priority(rp.pid).unwrap_or(PriorityClass::Normal);

            let facts = ProcessFacts {
                name: rp.name.clone(),
                exe_path: exe_path.clone(),
                publisher,
                signed,
                parent_name: None,
                has_window,
                is_foreground,
                cpu_usage,
                memory_bytes: working_set,
                is_registered_game: false,
                registered_game_names: registered_games.to_vec(),
                overlay_names: overlay_names.to_vec(),
            };

            let (classification, protection) = classify(&facts, allowlist);
            let eligible = is_optimization_eligible(
                classification.category,
                protection.protected,
                classification.is_game_candidate,
                cpu_usage,
                working_set,
            );

            out.push(ProcessInfo {
                pid: rp.pid,
                name: rp.name,
                exe_path,
                cpu_usage,
                memory_bytes: working_set,
                private_bytes,
                disk_read_bytes: 0,
                disk_written_bytes: 0,
                priority,
                priority_raw: None,
                publisher: facts.publisher,
                signed: facts.signed,
                category: classification.category,
                classification_reason: classification.reason,
                protection,
                optimization_eligible: eligible,
                status: if has_window { "Running".into() } else { "Background".into() },
                parent_pid: if rp.parent_pid == 0 { None } else { Some(rp.parent_pid) },
                start_time: creation_time,
                threads: rp.threads,
                has_window,
                is_foreground,
                is_game_candidate: classification.is_game_candidate,
            });
        }

        self.prev_cpu.retain(|pid, _| alive.contains(pid));
        out
    }
}

impl Default for ProcessEnumerator {
    fn default() -> Self {
        Self::new()
    }
}

/// Sort helper used by the UI: CPU first, then memory.
pub fn sort_by_cpu(list: &mut [ProcessInfo]) {
    list.sort_by(|a, b| {
        b.cpu_usage
            .partial_cmp(&a.cpu_usage)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.memory_bytes.cmp(&a.memory_bytes))
    });
}

pub fn sort_by_memory(list: &mut [ProcessInfo]) {
    list.sort_by(|a, b| b.memory_bytes.cmp(&a.memory_bytes));
}

/// Count processes per category and protection state.
pub fn counts(list: &[ProcessInfo]) -> crate::types::ProcessCounts {
    use std::collections::BTreeMap;
    let mut by_category: BTreeMap<String, usize> = BTreeMap::new();
    let mut protected = 0;
    let mut manageable = 0;
    let mut games = 0;
    let mut overlays = 0;
    for p in list {
        *by_category.entry(p.category.key().to_string()).or_insert(0) += 1;
        if p.protection.protected {
            protected += 1;
        } else if p.optimization_eligible {
            manageable += 1;
        }
        if p.category == ProcessCategory::Game {
            games += 1;
        }
        if p.category == ProcessCategory::Overlay {
            overlays += 1;
        }
    }
    crate::types::ProcessCounts {
        total: list.len(),
        protected,
        manageable,
        games,
        overlays,
        by_category,
    }
}
