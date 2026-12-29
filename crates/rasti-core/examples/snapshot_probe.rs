//! Headless smoke test for the RASTI BOOST core.
//!
//! It exercises the real Windows APIs (process enumeration, protection rules,
//! telemetry, PDH counters, signature checks, journal apply/restore) without
//! starting the Tauri shell, so runtime behaviour can be verified from a
//! terminal:
//!
//! ```text
//! cargo run -p rasti-core --example snapshot_probe
//! ```

use rasti_core::database::Database;
use rasti_core::overlay_detector;
use rasti_core::process_manager::ProcessEnumerator;
use rasti_core::telemetry::Telemetry;
use std::time::Duration;

fn main() {
    println!("== RASTI BOOST core probe ==");

    // 1. Protection rules ---------------------------------------------------
    let lsass = rasti_core::process_protection::evaluate("lsass.exe", None, None, &[]);
    println!(
        "[protection] lsass.exe protected={} category={:?}",
        lsass.protected, lsass.category
    );
    let notepad = rasti_core::process_protection::evaluate("notepad.exe", None, None, &[]);
    println!(
        "[protection] notepad.exe protected={} category={:?}",
        notepad.protected, notepad.category
    );

    // 2. Database -----------------------------------------------------------
    let db_path = std::env::temp_dir().join("rasti_probe.db");
    let _ = std::fs::remove_file(&db_path);
    let db = match Database::open(&db_path) {
        Ok(db) => {
            println!("[database] opened {}", db_path.display());
            println!("[database] stored mode setting: {:?}", db.get_setting("mode"));
            db
        }
        Err(e) => {
            println!("[database] ERROR: {e}");
            return;
        }
    };

    // 3. Process enumeration ------------------------------------------------
    let mut enumerator = ProcessEnumerator::new();
    let overlays = overlay_detector::all_overlay_process_names();
    let _ = enumerator.refresh(&overlays, &[], &[]); // prime CPU counters
    std::thread::sleep(Duration::from_millis(700));
    let mut procs = enumerator.refresh(&overlays, &[], &[]);
    procs.sort_by(|a, b| b.cpu_usage.partial_cmp(&a.cpu_usage).unwrap_or(std::cmp::Ordering::Equal));
    let protected = procs.iter().filter(|p| p.protection.protected).count();
    let eligible = procs.iter().filter(|p| p.optimization_eligible).count();
    println!(
        "[processes] {} processes ({} protected, {} eligible)",
        procs.len(),
        protected,
        eligible
    );
    for p in procs.iter().take(10) {
        println!(
            "  {:>6}  {:<28} cpu={:>5.1}%  mem={:>8}  prio={:<12} cat={:<18} protected={}",
            p.pid,
            p.name,
            p.cpu_usage,
            format_bytes(p.memory_bytes),
            format!("{:?}", p.priority),
            format!("{:?}", p.category),
            p.protection.protected
        );
    }

    // 4. Telemetry ----------------------------------------------------------
    let mut telemetry = Telemetry::new();
    let _ = telemetry.refresh(enumerator.system());
    std::thread::sleep(Duration::from_millis(700));
    let (cpu, mem, gpu, disk, net) = telemetry.refresh(enumerator.system());
    println!(
        "[telemetry] cpu={:.1}% cores={} freq={:.0}MHz temp={:?}",
        cpu.usage_percent, cpu.core_count, cpu.frequency_mhz, cpu.temperature_c
    );
    println!(
        "[telemetry] mem={:.1}% used={} total={}",
        mem.percent,
        format_bytes(mem.used_bytes),
        format_bytes(mem.total_bytes)
    );
    match &gpu {
        Some(g) => println!(
            "[telemetry] gpu={} usage={:?}% dedicated={:?}",
            g.name, g.usage_percent, g.dedicated_bytes
        ),
        None => println!("[telemetry] gpu=N/A (no GPU counters exposed)"),
    }
    println!(
        "[telemetry] disk r={:.0}B/s w={:.0}B/s net rx={:.0}B/s tx={:.0}B/s",
        disk.read_bytes_per_sec, disk.write_bytes_per_sec, net.rx_bytes_per_sec, net.tx_bytes_per_sec
    );

    // 5. Own-process priority round trip through the journal ---------------
    let me = std::process::id();
    let created = rasti_core::winapi::creation_time(me).unwrap_or(0);
    let original = rasti_core::winapi::get_priority(me);
    println!("[journal] self pid={me} start={created} priority={original:?}");
    match rasti_core::restoration_engine::apply_priority_change(
        &db,
        me,
        "snapshot_probe.exe",
        None,
        created,
        rasti_core::types::PriorityClass::BelowNormal,
        "probe",
        None,
    ) {
        Ok(change_id) => {
            let now = rasti_core::winapi::get_priority(me);
            println!("[journal] applied change #{change_id} -> priority={now:?}");
            match db.list_changes(1).into_iter().next() {
                Some(record) => {
                    let outcome = rasti_core::restoration_engine::restore_change(&db, &record);
                    println!(
                        "[journal] restore outcome={} detail={}",
                        outcome.status_key(),
                        outcome.detail()
                    );
                }
                None => println!("[journal] restore ERROR: change #{change_id} not found in journal"),
            }
            println!("[journal] priority after restore={:?}", rasti_core::winapi::get_priority(me));
        }
        Err(e) => println!("[journal] apply ERROR: {e}"),
    }

    let _ = std::fs::remove_file(&db_path);
    println!("== probe finished ==");
}

fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut v = bytes as f64;
    let mut i = 0;
    while v >= 1024.0 && i < UNITS.len() - 1 {
        v /= 1024.0;
        i += 1;
    }
    if i == 0 {
        format!("{:.0} {}", v, UNITS[i])
    } else {
        format!("{:.1} {}", v, UNITS[i])
    }
}
