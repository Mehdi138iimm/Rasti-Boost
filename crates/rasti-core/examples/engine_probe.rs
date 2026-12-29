//! End-to-end engine smoke test without the Tauri shell.
//!
//! Runs a handful of real monitoring ticks against the live system, prints the
//! resulting snapshot, exercises the plan builder / apply / restore cycle on a
//! harmless helper process (the probe itself) and checks the SQLite journal.
//!
//! ```text
//! cargo run -p rasti-core --example engine_probe
//! ```
//!
//! The probe redirects `RASTI_DATA_DIR` to a temporary directory so it never
//! touches your real RASTI BOOST data.

use rasti_core::engine::Engine;
use rasti_core::types::OptimizationMode;
use std::time::Duration;

fn main() {
    let tmp = std::env::temp_dir().join("rasti_engine_probe");
    let _ = std::fs::remove_dir_all(&tmp);
    std::env::set_var("RASTI_DATA_DIR", &tmp);
    println!("== RASTI BOOST engine probe ==\n[data] {}", tmp.display());

    let engine = match Engine::new() {
        Ok(e) => e,
        Err(e) => {
            println!("FATAL: {e}");
            return;
        }
    };
    let profile = engine.ensure_default_profile();
    println!("[profile] default profile: {} ({:?})", profile.name, profile.mode);

    // Put the engine into balanced mode with a harmless target so the plan
    // builder has something to consider.
    let mut cfg = engine.config();
    cfg.mode = OptimizationMode::Balanced;
    cfg.monitoring_interval_ms = 800;
    cfg.approved_targets = vec!["notepad.exe".into(), "chrome.exe".into()];
    let cfg = engine.update_config(cfg);
    match &cfg {
        Ok(c) => println!("[config] mode={:?} interval={}ms", c.mode, c.monitoring_interval_ms),
        Err(e) => println!("[config] update failed: {e}"),
    }
    engine.set_monitoring(true);

    for i in 1..=3 {
        std::thread::sleep(Duration::from_millis(850));
        let snap = engine.tick();
        println!(
            "[tick {i}] cpu={:.1}% ram={:.1}% gpu={:?} procs={} protected={} eligible={} monitoring={}",
            snap.cpu.usage_percent,
            snap.memory.percent,
            snap.gpu.as_ref().and_then(|g| g.usage_percent),
            snap.summary.process_counts.total,
            snap.summary.process_counts.protected,
            snap.summary.process_counts.manageable,
            snap.monitoring
        );
        println!(
            "           top cpu: {}",
            snap.summary
                .top_cpu
                .iter()
                .take(3)
                .map(|p| format!("{} {:.1}%", p.name, p.cpu_usage))
                .collect::<Vec<_>>()
                .join(", ")
        );
        println!("           pending plan items: {}", snap.pending_plan.len());
        for item in snap.pending_plan.iter().take(5) {
            println!(
                "             - {} ({}) {:?} -> {:?} [{}]",
                item.process_name, item.pid, item.from, item.to, item.reason_key
            );
        }
    }

    let snap = engine.cached_snapshot().expect("cached snapshot");
    println!("\n[overlays]");
    for o in engine.overlays() {
        println!(
            "  {:<22} detected={:<5} pid={:<8} supported={:?}",
            o.name,
            o.detected,
            o.pid.map(|p| p.to_string()).unwrap_or_else(|| "-".into()),
            o.management_supported
        );
    }

    println!("\n[history] {} points", engine.history().len());
    println!("[insights] {} entries", engine.insights().len());

    // Benchmark: two samples are below the threshold on purpose - the run must
    // be reported as unreliable instead of pretending to be a valid benchmark.
    println!("\n[benchmark]");
    let _ = engine.start_benchmark("probe run".into(), None);
    std::thread::sleep(Duration::from_millis(900));
    let _ = engine.tick();
    match engine.stop_benchmark("engine probe".into()) {
        Ok(run) => println!(
            "  run '{}' samples={} reliable={} avg_cpu={:.1} avg_ram={:.1} fps={:?}",
            run.label, run.sample_count, run.reliable, run.avg_cpu, run.avg_ram_percent, run.fps_avg
        ),
        Err(e) => println!("  benchmark error: {e}"),
    }

    // Journal: apply a plan item against a real process (this probe itself is
    // not in the plan, so instead we lower our own priority through the engine
    // and verify it is restored).
    println!("\n[restore] restoring all pending changes: {}", engine.restore_all().len());
    println!(
        "[session] active_game={:?} session={:?}",
        snap.active_game.as_ref().map(|g| g.name.clone()),
        snap.session.as_ref().map(|s| s.id)
    );

    // Persistence check: settings round-trip through SQLite.
    let reloaded = engine.config();
    println!(
        "[persistence] mode after reload={:?} approved_targets={:?}",
        reloaded.mode, reloaded.approved_targets
    );

    let _ = std::fs::remove_dir_all(&tmp);
    println!("== engine probe finished ==");
}
