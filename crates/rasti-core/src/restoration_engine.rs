//! Automatic restoration engine.
//!
//! Every temporary change RASTI BOOST makes is written to a persistent journal
//! **before** it is applied. The journal records the PID, the process creation
//! time (to defend against PID reuse), the original value, the new value, the
//! reason and the timestamp. When a game exits - or when the app crashed and
//! restarts - the engine walks the journal and puts everything back.
//!
//! Restoration is deliberately careful:
//! * if the PID now belongs to a different process (identity mismatch) we skip,
//! * if somebody else changed the value after us we do not overwrite it,
//! * we never terminate a process in order to restore a setting.

use crate::database::{now_ts, Database};
use crate::types::{ChangeRecord, PriorityClass};
use crate::winapi;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RestoreOutcome {
    /// Original value written back.
    Restored,
    /// Process no longer exists (exited / crashed).
    ProcessGone,
    /// PID exists but belongs to another process (PID reuse).
    IdentityMismatch,
    /// Current value differs from what we set - someone else changed it.
    ChangedExternally(String),
    /// Could not write the value (permission, etc.).
    Failed(String),
}

impl RestoreOutcome {
    pub fn status_key(&self) -> &'static str {
        match self {
            Self::Restored => "restored",
            Self::ProcessGone => "process_gone",
            Self::IdentityMismatch => "pid_reused",
            Self::ChangedExternally(_) => "changed_externally",
            Self::Failed(_) => "failed",
        }
    }

    pub fn detail(&self) -> String {
        match self {
            Self::Restored => "Original setting restored.".into(),
            Self::ProcessGone => "Process exited before restoration.".into(),
            Self::IdentityMismatch => "PID was reused by another process; skipped.".into(),
            Self::ChangedExternally(v) => format!("Value was changed to '{}' by someone else; left untouched.", v),
            Self::Failed(e) => e.clone(),
        }
    }

    pub fn is_terminal(&self) -> bool {
        !matches!(self, Self::Failed(_))
    }
}

/// Apply a priority change and record it in the journal.
///
/// Returns the journal row id on success. The journal row is written *before*
/// the change is applied so a crash mid-apply still leaves a recoverable entry.
pub fn apply_priority_change(
    db: &Database,
    pid: u32,
    process_name: &str,
    exe_path: Option<&str>,
    start_time: u64,
    new_class: PriorityClass,
    reason: &str,
    session_id: Option<i64>,
) -> Result<i64, String> {
    if new_class == PriorityClass::Realtime {
        return Err("REALTIME priority is never applied by RASTI BOOST.".into());
    }
    let original = winapi::get_priority(pid)
        .ok_or_else(|| "Cannot read the current priority (process gone or access denied).".to_string())?;
    if original == new_class {
        return Err(format!("Priority is already '{}'.", new_class.key()));
    }

    let record = ChangeRecord {
        id: 0,
        pid,
        process_name: process_name.to_string(),
        exe_path: exe_path.map(|s| s.to_string()),
        process_start_time: start_time,
        setting: "priority_class".into(),
        original_value: original.key().into(),
        new_value: new_class.key().into(),
        reason: reason.to_string(),
        session_id,
        applied_at: now_ts(),
        restored_at: None,
        restore_status: None,
    };
    let change_id = db.insert_change(&record)?;

    match winapi::set_priority(pid, new_class) {
        Ok(()) => {
            db.log(
                "optimize",
                process_name,
                &format!("priority {} -> {} ({})", original.key(), new_class.key(), reason),
                "ok",
            );
            Ok(change_id)
        }
        Err(e) => {
            // Roll the journal entry back so it does not linger as "pending".
            let _ = db.mark_change_restored(change_id, "failed");
            db.log("optimize", process_name, &format!("priority change failed: {e}"), "error");
            Err(e)
        }
    }
}

/// Restore one journal entry. Always updates the journal with the outcome.
pub fn restore_change(db: &Database, change: &ChangeRecord) -> RestoreOutcome {
    let outcome = restore_change_inner(change);
    let _ = db.mark_change_restored(change.id, outcome.status_key());
    db.log(
        "restore",
        &change.process_name,
        &format!("{} -> {}: {}", change.new_value, change.original_value, outcome.detail()),
        outcome.status_key(),
    );
    outcome
}

fn restore_change_inner(change: &ChangeRecord) -> RestoreOutcome {
    // 1. Does the process still exist with the same identity?
    let Some(actual_start) = winapi::creation_time(change.pid) else {
        return RestoreOutcome::ProcessGone;
    };
    if change.process_start_time != 0 && actual_start != change.process_start_time {
        return RestoreOutcome::IdentityMismatch;
    }

    // 2. Read the current value - did anyone else change it?
    let Some(current) = winapi::get_priority(change.pid) else {
        return RestoreOutcome::ProcessGone;
    };
    let expected = PriorityClass::from_key(&change.new_value).unwrap_or(PriorityClass::Normal);
    if current != expected {
        return RestoreOutcome::ChangedExternally(current.key().to_string());
    }

    // 3. Write the original value back.
    let Some(original) = PriorityClass::from_key(&change.original_value) else {
        return RestoreOutcome::Failed("unknown original priority value".into());
    };
    match winapi::set_priority(change.pid, original) {
        Ok(()) => RestoreOutcome::Restored,
        Err(e) => RestoreOutcome::Failed(e),
    }
}

/// Walk every pending journal entry and try to restore it.
/// Used after a game exits and during crash recovery on startup.
pub fn restore_all_pending(db: &Database) -> Vec<(ChangeRecord, RestoreOutcome)> {
    let pending = db.pending_changes();
    let mut results = Vec::with_capacity(pending.len());
    for change in pending {
        let outcome = restore_change(db, &change);
        results.push((change, outcome));
    }
    results
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn temp_db(name: &str) -> Database {
        let path = std::env::temp_dir().join(format!("rasti_restore_{}_{}.db", name, std::process::id()));
        let _ = std::fs::remove_file(&path);
        Database::open(Path::new(&path)).expect("db")
    }

    fn dead_pid() -> u32 {
        // PID that almost certainly does not exist.
        let mut pid = 0x00FF_FF00u32;
        while winapi::creation_time(pid).is_some() && pid > 0x0000_1000 {
            pid -= 1;
        }
        pid
    }

    #[test]
    fn restoring_dead_process_is_reported_as_gone() {
        let db = temp_db("gone");
        let change = ChangeRecord {
            id: 1,
            pid: dead_pid(),
            process_name: "ghost.exe".into(),
            exe_path: None,
            process_start_time: 12345,
            setting: "priority_class".into(),
            original_value: "normal".into(),
            new_value: "below_normal".into(),
            reason: "test".into(),
            session_id: None,
            applied_at: now_ts(),
            restored_at: None,
            restore_status: None,
        };
        let outcome = restore_change_inner(&change);
        assert_eq!(outcome, RestoreOutcome::ProcessGone);
    }

    #[test]
    fn pid_reuse_is_detected() {
        // Use our own process: the PID is alive but the recorded start time is wrong.
        let me = std::process::id();
        let change = ChangeRecord {
            id: 2,
            pid: me,
            process_name: "self".into(),
            exe_path: None,
            process_start_time: 1, // deliberately wrong
            setting: "priority_class".into(),
            original_value: "normal".into(),
            new_value: "below_normal".into(),
            reason: "test".into(),
            session_id: None,
            applied_at: now_ts(),
            restored_at: None,
            restore_status: None,
        };
        assert_eq!(restore_change_inner(&change), RestoreOutcome::IdentityMismatch);
    }

    #[test]
    fn external_change_is_not_overwritten() {
        let me = std::process::id();
        let start = winapi::creation_time(me).unwrap_or(0);
        let change = ChangeRecord {
            id: 3,
            pid: me,
            process_name: "self".into(),
            exe_path: None,
            process_start_time: start,
            setting: "priority_class".into(),
            original_value: "normal".into(),
            // We pretend we had set REALTIME; the real value differs -> skip.
            new_value: "realtime".into(),
            reason: "test".into(),
            session_id: None,
            applied_at: now_ts(),
            restored_at: None,
            restore_status: None,
        };
        match restore_change_inner(&change) {
            RestoreOutcome::ChangedExternally(_) => {}
            other => panic!("expected ChangedExternally, got {:?}", other),
        }
    }

    #[test]
    fn realtime_is_refused() {
        let db = temp_db("realtime");
        let me = std::process::id();
        let res = apply_priority_change(
            &db,
            me,
            "self",
            None,
            0,
            PriorityClass::Realtime,
            "test",
            None,
        );
        assert!(res.is_err());
    }

    #[test]
    fn priority_roundtrip_on_own_process() {
        let db = temp_db("roundtrip");
        let me = std::process::id();
        let start = winapi::creation_time(me).unwrap_or(0);
        let original = winapi::get_priority(me).unwrap_or(PriorityClass::Normal);
        if original != PriorityClass::BelowNormal {
            let id = apply_priority_change(
                &db,
                me,
                "self",
                None,
                start,
                PriorityClass::BelowNormal,
                "unit test",
                None,
            )
            .expect("apply");
            assert_eq!(winapi::get_priority(me), Some(PriorityClass::BelowNormal));
            let pending = db.pending_changes();
            assert_eq!(pending.len(), 1);
            let outcome = restore_change(&db, &pending[0]);
            assert_eq!(outcome, RestoreOutcome::Restored);
            assert_eq!(winapi::get_priority(me), Some(original));
            assert!(db.pending_changes().is_empty());
            let _ = id;
        }
    }
}
