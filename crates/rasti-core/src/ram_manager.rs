//! RAM diagnostics.
//!
//! RASTI BOOST deliberately does **not** implement "RAM cleaners": emptying
//! working sets or clearing standby memory just forces Windows to re-fault
//! pages back from disk and typically makes games stutter more, not less.
//! Instead this module measures, diagnoses and recommends.

use crate::types::ProcessInfo;
use std::collections::{HashMap, HashSet, VecDeque};

#[derive(Debug, Clone)]
pub struct MemoryInsight {
    pub pid: u32,
    pub name: String,
    pub memory_bytes: u64,
    pub growth_bytes: u64,
    pub growth_percent: f32,
    pub window_secs: i64,
    pub leak_suspected: bool,
    pub note_key: &'static str,
}

pub struct RamMonitor {
    history: HashMap<u32, VecDeque<(i64, u64)>>,
    names: HashMap<u32, String>,
    max_samples: usize,
}

impl RamMonitor {
    pub fn new(max_samples: usize) -> Self {
        Self {
            history: HashMap::new(),
            names: HashMap::new(),
            max_samples: max_samples.max(4),
        }
    }

    pub fn clear(&mut self) {
        self.history.clear();
        self.names.clear();
    }

    /// Feed a fresh process list and get insights for the interesting ones.
    pub fn observe(&mut self, processes: &[ProcessInfo], ts: i64) -> Vec<MemoryInsight> {
        let mut alive = HashSet::new();
        for p in processes {
            alive.insert(p.pid);
            self.names.insert(p.pid, p.name.clone());
            let entry = self.history.entry(p.pid).or_default();
            entry.push_back((ts, p.memory_bytes));
            while entry.len() > self.max_samples {
                entry.pop_front();
            }
        }
        // Forget dead processes so PID reuse cannot mix histories and memory stays bounded.
        self.history.retain(|pid, _| alive.contains(pid));
        self.names.retain(|pid, _| alive.contains(pid));

        let mut out = Vec::new();
        for (pid, samples) in &self.history {
            if samples.len() < 6 {
                continue;
            }
            let insight = analyse(*pid, self.names.get(pid).cloned().unwrap_or_default(), samples);
            if insight.leak_suspected || insight.memory_bytes > 0 {
                out.push(insight);
            }
        }
        // Largest suspected leaks first, then biggest consumers.
        out.sort_by(|a, b| {
            b.leak_suspected
                .cmp(&a.leak_suspected)
                .then_with(|| b.growth_bytes.cmp(&a.growth_bytes))
                .then_with(|| b.memory_bytes.cmp(&a.memory_bytes))
        });
        out.truncate(12);
        out
    }
}

/// Analyse one process' memory samples.
pub fn analyse(pid: u32, name: String, samples: &VecDeque<(i64, u64)>) -> MemoryInsight {
    let first = samples.front().copied().unwrap_or((0, 0));
    let last = samples.back().copied().unwrap_or((0, 0));
    let window_secs = (last.0 - first.0).max(0);
    let growth = last.1.saturating_sub(first.1);
    let growth_percent = if first.1 > 0 {
        (growth as f32 / first.1 as f32) * 100.0
    } else {
        0.0
    };

    // Count how often memory increased between consecutive samples.
    let mut ups = 0usize;
    let mut pairs = 0usize;
    let mut prev: Option<u64> = None;
    for (_, v) in samples {
        if let Some(p) = prev {
            pairs += 1;
            if *v > p {
                ups += 1;
            }
        }
        prev = Some(*v);
    }
    let monotonic = if pairs > 0 { ups as f32 / pairs as f32 } else { 0.0 };

    // Leak heuristics: sustained growth across at least 45 seconds, at least
    // 64 MB absolute growth, at least 15% relative growth, mostly increasing.
    let leak_suspected = window_secs >= 45
        && growth >= 64 * 1024 * 1024
        && growth_percent >= 15.0
        && monotonic >= 0.75;

    MemoryInsight {
        pid,
        name,
        memory_bytes: last.1,
        growth_bytes: growth,
        growth_percent,
        window_secs,
        leak_suspected,
        note_key: if leak_suspected {
            "ram.note.possible_leak"
        } else {
            "ram.note.stable"
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn samples(vals: &[(i64, u64)]) -> VecDeque<(i64, u64)> {
        vals.iter().copied().collect()
    }

    #[test]
    fn stable_process_is_not_a_leak() {
        let s = samples(&[
            (0, 300 << 20),
            (10, 302 << 20),
            (20, 299 << 20),
            (30, 303 << 20),
            (40, 301 << 20),
            (50, 300 << 20),
        ]);
        let i = analyse(1, "stable.exe".into(), &s);
        assert!(!i.leak_suspected);
    }

    #[test]
    fn steadily_growing_process_is_flagged() {
        let mut v: Vec<(i64, u64)> = Vec::new();
        for k in 0..8 {
            v.push((k * 10, (200u64 + (k as u64) * 40) << 20)); // +40MB every 10s
        }
        let s = samples(&v);
        let i = analyse(2, "leaky.exe".into(), &s);
        assert!(i.leak_suspected, "expected leak, got {:?}", i);
        assert!(i.growth_bytes >= 280 << 20);
    }

    #[test]
    fn short_window_is_not_enough() {
        let s = samples(&[(0, 100 << 20), (5, 300 << 20), (10, 500 << 20)]);
        let i = analyse(3, "fast.exe".into(), &s);
        assert!(!i.leak_suspected);
    }
}
