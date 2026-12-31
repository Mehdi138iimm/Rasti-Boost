//! CPU optimisation: planning and applying safe priority changes.
//!
//! # Priority vs. quota
//!
//! A *priority class* is a scheduling hint. `BELOW_NORMAL` tells the Windows
//! scheduler "when this thread competes with a normal-priority thread, let the
//! other one run first". It does **not** cap CPU usage: if nothing else needs
//! the CPU, a below-normal process will happily use 100% of a core. That is
//! exactly what we want for background helpers while a game runs.
//!
//! A *CPU quota* (Job Object `CpuRate`) is a hard cap enforced by the kernel.
//! It only applies to processes placed inside the job, and a process can only
//! be placed in a job safely if RASTI BOOST launched it. We therefore never
//! attach arbitrary existing processes to jobs.

use crate::types::{ActionKind, OptimizationMode, PlanItem, PriorityClass, ProcessCategory, ProcessInfo};

/// Process names that are safe to consider for a priority change, filtered by
/// the user's approval list.
pub fn is_approved(name: &str, approved: &[String]) -> bool {
    let n = name.to_ascii_lowercase();
    approved.iter().any(|a| a.to_ascii_lowercase() == n)
}

/// Decide whether a process is a valid target for a priority change.
fn eligible_target(
    p: &ProcessInfo,
    approved: &[String],
    include_overlays: bool,
    managed_overlay_names: &[String],
) -> bool {
    if p.protection.protected || p.is_game_candidate {
        return false;
    }
    if p.category == ProcessCategory::Game || p.category == ProcessCategory::EssentialWindows || p.category == ProcessCategory::SystemService {
        return false;
    }
    if p.category == ProcessCategory::Unknown {
        return false;
    }
    if p.category == ProcessCategory::Overlay {
        if !include_overlays {
            return false;
        }
        let managed = managed_overlay_names
            .iter()
            .any(|n| n.eq_ignore_ascii_case(&p.name));
        if !managed {
            return false;
        }
    } else if !is_approved(&p.name, approved) {
        return false;
    }
    // Already below normal or idle: nothing to do.
    if matches!(p.priority, PriorityClass::BelowNormal | PriorityClass::Idle) {
        return false;
    }
    // Only act on processes that actually cost something.
    p.cpu_usage >= 0.5 || p.memory_bytes >= 120 * 1024 * 1024
}

/// Build the list of proposed actions for the given mode.
///
/// * `Safe` - monitoring only, nothing is proposed.
/// * `Balanced` - lower priority of approved background apps.
/// * `Advanced` - same as balanced, plus overlays configured for management.
pub fn build_plan(
    mode: OptimizationMode,
    processes: &[ProcessInfo],
    approved: &[String],
    overlay_ids_to_manage: &[String],
    overlay_process_names: &[String],
) -> Vec<PlanItem> {
    if mode == OptimizationMode::Safe {
        return Vec::new();
    }

    let include_overlays = !overlay_ids_to_manage.is_empty() && !overlay_process_names.is_empty();

    let mut plan: Vec<PlanItem> = Vec::new();

    for p in processes {
        if !eligible_target(p, approved, include_overlays, overlay_process_names) {
            continue;
        }
        let is_overlay = p.category == ProcessCategory::Overlay;

        let target = PriorityClass::BelowNormal;
        plan.push(PlanItem {
            pid: p.pid,
            process_name: p.name.clone(),
            action: ActionKind::LowerPriority,
            from: Some(p.priority.key().to_string()),
            to: Some(target.key().to_string()),
            reason_key: if is_overlay {
                "plan.reason.overlay_priority".into()
            } else {
                "plan.reason.background_priority".into()
            },
            reason_detail: format!(
                "Lower the scheduling priority of {} so the game's threads win CPU time when they need it. This is a scheduling hint, not a hard CPU limit.",
                p.name
            ),
            requires_admin: false,
            reversible: true,
            approved: true,
        });
    }

    // Keep the heaviest processes when more than 24 candidates exist: sort by
    // current CPU usage (from the process snapshot) before capping the plan.
    plan.sort_by(|a, b| {
        let ca = processes.iter().find(|p| p.pid == a.pid).map(|p| p.cpu_usage).unwrap_or(0.0);
        let cb = processes.iter().find(|p| p.pid == b.pid).map(|p| p.cpu_usage).unwrap_or(0.0);
        cb.partial_cmp(&ca).unwrap_or(std::cmp::Ordering::Equal)
    });
    plan.truncate(24);
    plan
}

/// Overlay processes that the user asked to close while gaming.
pub fn build_overlay_close_plan(
    mode: OptimizationMode,
    processes: &[ProcessInfo],
    close_names: &[String],
) -> Vec<PlanItem> {
    if mode == OptimizationMode::Safe {
        return Vec::new();
    }
    let mut plan = Vec::new();
    for p in processes {
        if p.category != ProcessCategory::Overlay {
            continue;
        }
        if p.protection.protected {
            continue;
        }
        if !close_names.iter().any(|n| n.eq_ignore_ascii_case(&p.name)) {
            continue;
        }
        plan.push(PlanItem {
            pid: p.pid,
            process_name: p.name.clone(),
            action: ActionKind::CloseOverlay,
            from: Some("running".into()),
            to: Some("closed".into()),
            reason_key: "plan.reason.overlay_close".into(),
            reason_detail: format!(
                "Close the overlay helper {} because you configured it to be closed while gaming. Unsaved overlay state may be lost.",
                p.name
            ),
            requires_admin: false,
            reversible: false,
            approved: false, // closing needs explicit confirmation
        });
    }
    plan
}

/// Human readable explanation keys for the UI (priority vs quota).
pub fn explain_priority_vs_quota() -> (&'static str, &'static str) {
    ("cpu.explain.priority", "cpu.explain.quota")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{ProtectionCategory, ProtectionInfo};

    fn proc(name: &str, cpu: f32, mem: u64, cat: ProcessCategory, prio: PriorityClass) -> ProcessInfo {
        ProcessInfo {
            pid: 100,
            name: name.into(),
            exe_path: None,
            cpu_usage: cpu,
            memory_bytes: mem,
            private_bytes: 0,
            disk_read_bytes: 0,
            disk_written_bytes: 0,
            priority: prio,
            priority_raw: None,
            publisher: None,
            signed: None,
            category: cat,
            classification_reason: String::new(),
            protection: ProtectionInfo::unprotected(),
            optimization_eligible: true,
            status: "Run".into(),
            parent_pid: None,
            start_time: 0,
            threads: 1,
            has_window: false,
            is_foreground: false,
            is_game_candidate: false,
        }
    }

    #[test]
    fn safe_mode_plans_nothing() {
        let p = proc("chrome.exe", 12.0, 500 << 20, ProcessCategory::UserApplication, PriorityClass::Normal);
        let plan = build_plan(OptimizationMode::Safe, &[p], &["chrome.exe".into()], &[], &[]);
        assert!(plan.is_empty());
    }

    #[test]
    fn approved_background_app_is_lowered() {
        let p = proc("chrome.exe", 12.0, 500 << 20, ProcessCategory::UserApplication, PriorityClass::Normal);
        let plan = build_plan(OptimizationMode::Balanced, &[p], &["chrome.exe".into()], &[], &[]);
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].action, ActionKind::LowerPriority);
        assert_eq!(plan[0].to.as_deref(), Some("below_normal"));
    }

    #[test]
    fn unapproved_app_is_not_touched() {
        let p = proc("weird.exe", 30.0, 900 << 20, ProcessCategory::UserApplication, PriorityClass::Normal);
        let plan = build_plan(OptimizationMode::Balanced, &[p], &["chrome.exe".into()], &[], &[]);
        assert!(plan.is_empty());
    }

    #[test]
    fn protected_process_is_never_planned() {
        let mut p = proc("lsass.exe", 5.0, 100 << 20, ProcessCategory::EssentialWindows, PriorityClass::Normal);
        p.protection = ProtectionInfo {
            protected: true,
            category: ProtectionCategory::WindowsCore,
            reason_key: "protection.windows_core".into(),
            reason_detail: String::new(),
            limitations: vec![],
            safe_alternatives: vec![],
        };
        let plan = build_plan(OptimizationMode::Advanced, &[p], &["lsass.exe".into()], &[], &[]);
        assert!(plan.is_empty());
    }

    #[test]
    fn already_lowered_is_skipped() {
        let p = proc("chrome.exe", 12.0, 500 << 20, ProcessCategory::UserApplication, PriorityClass::BelowNormal);
        let plan = build_plan(OptimizationMode::Balanced, &[p], &["chrome.exe".into()], &[], &[]);
        assert!(plan.is_empty());
    }

    #[test]
    fn game_is_never_lowered() {
        let mut p = proc("cs2.exe", 40.0, 2000 << 20, ProcessCategory::Game, PriorityClass::Normal);
        p.is_game_candidate = true;
        let plan = build_plan(OptimizationMode::Balanced, &[p], &["cs2.exe".into()], &[], &[]);
        assert!(plan.is_empty());
    }

    #[test]
    fn managed_overlay_is_planned_without_target_list_entry() {
        let p = proc("discord.exe", 3.5, 300 << 20, ProcessCategory::Overlay, PriorityClass::Normal);
        let plan = build_plan(
            OptimizationMode::Balanced,
            &[p],
            &[],
            &["discord".into()],
            &["discord.exe".into()],
        );
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].action, ActionKind::LowerPriority);
        assert_eq!(plan[0].reason_key, "plan.reason.overlay_priority");
    }
}
