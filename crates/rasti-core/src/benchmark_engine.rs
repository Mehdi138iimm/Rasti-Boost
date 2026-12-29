//! Objective before/after benchmarking.
//!
//! A benchmark run records what actually happened: CPU load, RAM load, GPU load
//! (when the machine exposes it), background process activity, and - when a
//! frame-capture source is available - FPS / frame time. Nothing is invented:
//! missing metrics stay `None` and comparisons refuse to draw conclusions from
//! too few samples.

use crate::database::now_ts;
use crate::types::{
    BenchmarkComparison, BenchmarkRun, BenchmarkSample, OptimizationMode,
};

pub const MIN_SAMPLES: usize = 20;
pub const MIN_DURATION_SECS: i64 = 20;

pub struct BenchmarkState {
    pub label: String,
    pub mode: OptimizationMode,
    pub game_name: Option<String>,
    pub started_at: i64,
    pub samples: Vec<BenchmarkSample>,
}

impl BenchmarkState {
    pub fn new(label: String, mode: OptimizationMode, game_name: Option<String>) -> Self {
        Self {
            label: if label.trim().is_empty() { "Benchmark".into() } else { label },
            mode,
            game_name,
            started_at: now_ts(),
            samples: Vec::new(),
        }
    }

    pub fn push_sample(&mut self, sample: BenchmarkSample) {
        // Cap at ~2 hours of 1 Hz samples.
        if self.samples.len() < 7200 {
            self.samples.push(sample);
        }
    }
}

fn mean_opt(values: &[f32]) -> Option<f32> {
    if values.is_empty() {
        None
    } else {
        Some(values.iter().sum::<f32>() / values.len() as f32)
    }
}

/// Turn raw samples into a stored benchmark run.
pub fn finalise(state: BenchmarkState, notes: &str) -> (BenchmarkRun, Vec<BenchmarkSample>) {
    let samples = state.samples;
    let duration = (now_ts() - state.started_at).max(0);
    let cpu = mean_opt(&samples.iter().map(|s| s.cpu_percent).collect::<Vec<_>>()).unwrap_or(0.0);
    let ram = mean_opt(&samples.iter().map(|s| s.ram_percent).collect::<Vec<_>>()).unwrap_or(0.0);
    let gpu = mean_opt(&samples.iter().filter_map(|s| s.gpu_percent).collect::<Vec<_>>());
    let fps = mean_opt(&samples.iter().filter_map(|s| s.fps_avg).collect::<Vec<_>>());
    let fps_low = mean_opt(&samples.iter().filter_map(|s| s.fps_low_1).collect::<Vec<_>>());
    let frame = mean_opt(&samples.iter().filter_map(|s| s.frame_time_ms).collect::<Vec<_>>());
    let bg = if samples.is_empty() {
        0
    } else {
        (samples.iter().map(|s| s.background_processes).sum::<usize>() as f32 / samples.len() as f32).round() as usize
    };

    let reliable = samples.len() >= MIN_SAMPLES && duration >= MIN_DURATION_SECS;

    let run = BenchmarkRun {
        id: 0,
        label: state.label,
        mode: state.mode,
        game_name: state.game_name,
        started_at: state.started_at,
        duration_secs: duration,
        sample_count: samples.len(),
        avg_cpu: cpu,
        avg_ram_percent: ram,
        avg_gpu: gpu,
        fps_avg: fps,
        fps_low_1: fps_low,
        frame_time_ms: frame,
        background_processes: bg,
        notes: notes.to_string(),
        reliable,
    };
    (run, samples)
}

/// Compare two runs. Deltas are `candidate - baseline`.
pub fn compare(baseline: &BenchmarkRun, candidate: &BenchmarkRun) -> BenchmarkComparison {
    let cpu_delta = candidate.avg_cpu - baseline.avg_cpu;
    let ram_delta = candidate.avg_ram_percent - baseline.avg_ram_percent;
    let gpu_delta = match (baseline.avg_gpu, candidate.avg_gpu) {
        (Some(a), Some(b)) => Some(b - a),
        _ => None,
    };
    let fps_delta = match (baseline.fps_avg, candidate.fps_avg) {
        (Some(a), Some(b)) if a > 0.0 => Some((b - a) / a * 100.0),
        _ => None,
    };
    let fps_low_delta = match (baseline.fps_low_1, candidate.fps_low_1) {
        (Some(a), Some(b)) if a > 0.0 => Some((b - a) / a * 100.0),
        _ => None,
    };
    let frame_time_delta = match (baseline.frame_time_ms, candidate.frame_time_ms) {
        (Some(a), Some(b)) => Some(b - a),
        _ => None,
    };

    let (verdict_key, explanation) = if !baseline.reliable || !candidate.reliable {
        (
            "benchmark.verdict.insufficient",
            format!(
                "Not enough data for a conclusion: baseline has {} sample(s) over {}s, candidate has {} sample(s) over {}s. At least {} samples over {}s are required per run.",
                baseline.sample_count, baseline.duration_secs, candidate.sample_count, candidate.duration_secs, MIN_SAMPLES, MIN_DURATION_SECS
            ),
        )
    } else if let Some(fps) = fps_delta {
        if fps > 3.0 {
            ("benchmark.verdict.improved", format!("Average FPS improved by {:.1}%.", fps))
        } else if fps < -3.0 {
            ("benchmark.verdict.regressed", format!("Average FPS dropped by {:.1}%.", -fps))
        } else {
            ("benchmark.verdict.neutral", "Frame rate is within ±3%, i.e. no measurable change.".into())
        }
    } else if cpu_delta <= -2.0 {
        (
            "benchmark.verdict.improved_cpu",
            format!("Frame data was unavailable, but average CPU load dropped by {:.1} percentage points.", -cpu_delta),
        )
    } else if cpu_delta >= 2.0 {
        (
            "benchmark.verdict.regressed",
            format!("Frame data was unavailable and average CPU load rose by {:.1} percentage points.", cpu_delta),
        )
    } else {
        (
            "benchmark.verdict.neutral",
            "No measurable difference in CPU load; frame data was unavailable, so FPS impact cannot be claimed.".into(),
        )
    };

    BenchmarkComparison {
        baseline: baseline.clone(),
        candidate: candidate.clone(),
        cpu_delta,
        ram_delta,
        gpu_delta,
        fps_delta,
        fps_low_delta,
        frame_time_delta,
        verdict_key: verdict_key.to_string(),
        explanation,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(cpu: f32, fps: Option<f32>) -> BenchmarkSample {
        BenchmarkSample {
            ts: 0,
            cpu_percent: cpu,
            ram_percent: 50.0,
            gpu_percent: Some(40.0),
            gpu_mem_bytes: None,
            fps_avg: fps,
            fps_low_1: fps.map(|f| f * 0.8),
            frame_time_ms: fps.map(|f| 1000.0 / f),
            background_processes: 10,
            background_cpu_percent: 5.0,
        }
    }

    fn run(samples: Vec<BenchmarkSample>, secs: i64) -> BenchmarkRun {
        let mut st = BenchmarkState::new("t".into(), OptimizationMode::Balanced, None);
        st.started_at = now_ts() - secs;
        for s in samples {
            st.push_sample(s);
        }
        finalise(st, "").0
    }

    #[test]
    fn insufficient_samples_are_flagged() {
        let r = run(vec![sample(10.0, None); 3], 5);
        assert!(!r.reliable);
    }

    #[test]
    fn enough_samples_are_reliable() {
        let r = run(vec![sample(10.0, Some(60.0)); 30], 40);
        assert!(r.reliable);
        assert!((r.avg_cpu - 10.0).abs() < 0.01);
        assert_eq!(r.fps_avg, Some(60.0));
    }

    #[test]
    fn comparison_detects_cpu_reduction() {
        let base = run(vec![sample(30.0, None); 30], 40);
        let cand = run(vec![sample(20.0, None); 30], 40);
        let cmp = compare(&base, &cand);
        assert_eq!(cmp.verdict_key, "benchmark.verdict.improved_cpu");
        assert!((cmp.cpu_delta + 10.0).abs() < 0.01);
    }

    #[test]
    fn comparison_detects_fps_gain() {
        let base = run(vec![sample(30.0, Some(60.0)); 30], 40);
        let cand = run(vec![sample(25.0, Some(66.0)); 30], 40);
        let cmp = compare(&base, &cand);
        assert_eq!(cmp.verdict_key, "benchmark.verdict.improved");
        assert!(cmp.fps_delta.unwrap() > 9.0);
    }

    #[test]
    fn comparison_refuses_with_small_samples() {
        let base = run(vec![sample(30.0, Some(60.0)); 5], 10);
        let cand = run(vec![sample(20.0, Some(70.0)); 5], 10);
        let cmp = compare(&base, &cand);
        assert_eq!(cmp.verdict_key, "benchmark.verdict.insufficient");
    }
}
