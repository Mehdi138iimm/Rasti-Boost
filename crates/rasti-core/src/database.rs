//! SQLite persistence layer.
//!
//! All data stays on the local machine. The database lives inside the RASTI
//! BOOST data directory (see `paths.rs`), never in the Windows user profile
//! unless that is the only writable location.

use crate::types::{
    BenchmarkRun, BenchmarkSample, ChangeRecord, GameEntry, GameProfile, LogEntry, NewProfile,
    OptimizationMode, SessionReport,
};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;
use std::sync::Mutex;

pub fn now_ts() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("cannot create data dir: {e}"))?;
        }
        let conn = Connection::open(path).map_err(|e| format!("cannot open database: {e}"))?;
        let db = Self { conn: Mutex::new(conn) };
        db.migrate()?;
        Ok(db)
    }

    fn migrate(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute_batch(
            r#"
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                mode TEXT NOT NULL,
                targets TEXT NOT NULL DEFAULT '[]',
                overlays TEXT NOT NULL DEFAULT '[]',
                auto_apply INTEGER NOT NULL DEFAULT 1,
                is_default INTEGER NOT NULL DEFAULT 0,
                notes TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS games (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                exe_path TEXT NOT NULL UNIQUE,
                exe_name TEXT NOT NULL,
                icon_path TEXT,
                profile_id INTEGER,
                created_at INTEGER NOT NULL,
                last_played_at INTEGER,
                launch_count INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL DEFAULT 'manual'
            );

            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                game_id INTEGER,
                game_name TEXT NOT NULL,
                mode TEXT NOT NULL,
                started_at INTEGER NOT NULL,
                ended_at INTEGER,
                avg_cpu REAL DEFAULT 0,
                peak_cpu REAL DEFAULT 0,
                avg_ram REAL DEFAULT 0,
                peak_ram REAL DEFAULT 0,
                avg_gpu REAL,
                actions_applied INTEGER NOT NULL DEFAULT 0,
                restored_count INTEGER NOT NULL DEFAULT 0,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS changes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pid INTEGER NOT NULL,
                process_name TEXT NOT NULL,
                exe_path TEXT,
                process_start_time INTEGER NOT NULL DEFAULT 0,
                setting TEXT NOT NULL,
                original_value TEXT NOT NULL,
                new_value TEXT NOT NULL,
                reason TEXT NOT NULL,
                session_id INTEGER,
                applied_at INTEGER NOT NULL,
                restored_at INTEGER,
                restore_status TEXT
            );

            CREATE TABLE IF NOT EXISTS logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts INTEGER NOT NULL,
                kind TEXT NOT NULL,
                target TEXT NOT NULL,
                detail TEXT NOT NULL,
                result TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS benchmarks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                label TEXT NOT NULL,
                mode TEXT NOT NULL,
                game_name TEXT,
                started_at INTEGER NOT NULL,
                duration_secs INTEGER NOT NULL DEFAULT 0,
                sample_count INTEGER NOT NULL DEFAULT 0,
                avg_cpu REAL DEFAULT 0,
                avg_ram REAL DEFAULT 0,
                avg_gpu REAL,
                fps_avg REAL,
                fps_low_1 REAL,
                frame_time_ms REAL,
                background_processes INTEGER NOT NULL DEFAULT 0,
                notes TEXT NOT NULL DEFAULT '',
                reliable INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS benchmark_samples (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                run_id INTEGER NOT NULL,
                ts INTEGER NOT NULL,
                cpu REAL NOT NULL,
                ram REAL NOT NULL,
                gpu REAL,
                gpu_mem INTEGER,
                fps REAL,
                fps_low REAL,
                frame_time REAL,
                bg_processes INTEGER NOT NULL DEFAULT 0,
                bg_cpu REAL NOT NULL DEFAULT 0
            );
            "#,
        )
        .map_err(|e| format!("migration failed: {e}"))?;
        Ok(())
    }

    // ------------------------------------------------------------------
    // Settings
    // ------------------------------------------------------------------

    pub fn get_setting(&self, key: &str) -> Option<String> {
        let conn = self.conn.lock().ok()?;
        conn.query_row("SELECT value FROM settings WHERE key = ?1", params![key], |row| row.get(0))
            .optional()
            .ok()
            .flatten()
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO settings(key, value) VALUES(?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|e| format!("set_setting failed: {e}"))?;
        Ok(())
    }

    // ------------------------------------------------------------------
    // Profiles
    // ------------------------------------------------------------------

    fn row_to_profile(row: &rusqlite::Row<'_>) -> rusqlite::Result<GameProfile> {
        let targets: String = row.get("targets")?;
        let overlays: String = row.get("overlays")?;
        let mode: String = row.get("mode")?;
        Ok(GameProfile {
            id: row.get("id")?,
            name: row.get("name")?,
            mode: OptimizationMode::from_key(&mode),
            targets: serde_json::from_str(&targets).unwrap_or_default(),
            overlays: serde_json::from_str(&overlays).unwrap_or_default(),
            auto_apply: row.get::<_, i64>("auto_apply")? != 0,
            is_default: row.get::<_, i64>("is_default")? != 0,
            notes: row.get("notes")?,
            created_at: row.get("created_at")?,
        })
    }

    pub fn list_profiles(&self) -> Vec<GameProfile> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare("SELECT * FROM profiles ORDER BY is_default DESC, name COLLATE NOCASE") {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map([], Self::row_to_profile);
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    pub fn get_profile(&self, id: i64) -> Option<GameProfile> {
        let conn = self.conn.lock().ok()?;
        conn.query_row("SELECT * FROM profiles WHERE id = ?1", params![id], Self::row_to_profile)
            .optional()
            .ok()
            .flatten()
    }

    pub fn default_profile(&self) -> Option<GameProfile> {
        let conn = self.conn.lock().ok()?;
        conn.query_row(
            "SELECT * FROM profiles WHERE is_default = 1 ORDER BY id LIMIT 1",
            [],
            Self::row_to_profile,
        )
        .optional()
        .ok()
        .flatten()
    }

    pub fn create_profile(&self, p: &NewProfile) -> Result<GameProfile, String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        let targets = serde_json::to_string(&p.targets).unwrap_or_else(|_| "[]".into());
        let overlays = serde_json::to_string(&p.overlays).unwrap_or_else(|_| "[]".into());
        conn.execute(
            "INSERT INTO profiles(name, mode, targets, overlays, auto_apply, is_default, notes, created_at)
             VALUES(?1, ?2, ?3, ?4, ?5, 0, ?6, ?7)",
            params![
                p.name,
                p.mode.key(),
                targets,
                overlays,
                if p.auto_apply { 1 } else { 0 },
                p.notes,
                now_ts()
            ],
        )
        .map_err(|e| format!("create_profile failed: {e}"))?;
        let id = conn.last_insert_rowid();
        drop(conn);
        self.get_profile(id).ok_or_else(|| "profile vanished".to_string())
    }

    pub fn update_profile(&self, p: &GameProfile) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "UPDATE profiles SET name=?1, mode=?2, targets=?3, overlays=?4, auto_apply=?5, notes=?6 WHERE id=?7",
            params![
                p.name,
                p.mode.key(),
                serde_json::to_string(&p.targets).unwrap_or_else(|_| "[]".into()),
                serde_json::to_string(&p.overlays).unwrap_or_else(|_| "[]".into()),
                if p.auto_apply { 1 } else { 0 },
                p.notes,
                p.id
            ],
        )
        .map_err(|e| format!("update_profile failed: {e}"))?;
        Ok(())
    }

    pub fn set_default_profile(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute_batch("UPDATE profiles SET is_default = 0")
            .map_err(|e| e.to_string())?;
        conn.execute("UPDATE profiles SET is_default = 1 WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_profile(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        let is_default: i64 = conn
            .query_row(
                "SELECT COALESCE(is_default, 0) FROM profiles WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .unwrap_or(0);
        if is_default != 0 {
            return Err("The default profile cannot be deleted. Set another profile as default first.".into());
        }
        conn.execute("UPDATE games SET profile_id = NULL WHERE profile_id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM profiles WHERE id = ?1 AND is_default = 0", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ------------------------------------------------------------------
    // Games
    // ------------------------------------------------------------------

    fn row_to_game(row: &rusqlite::Row<'_>) -> rusqlite::Result<GameEntry> {
        Ok(GameEntry {
            id: row.get("id")?,
            name: row.get("name")?,
            exe_path: row.get("exe_path")?,
            exe_name: row.get("exe_name")?,
            icon_path: row.get("icon_path")?,
            profile_id: row.get("profile_id")?,
            profile_name: None,
            created_at: row.get("created_at")?,
            last_played_at: row.get("last_played_at")?,
            launch_count: row.get("launch_count")?,
            source: row.get("source")?,
        })
    }

    pub fn list_games(&self) -> Vec<GameEntry> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let sql = "SELECT g.*, p.name AS profile_name FROM games g
                   LEFT JOIN profiles p ON p.id = g.profile_id
                   ORDER BY COALESCE(g.last_played_at, g.created_at) DESC";
        let mut stmt = match conn.prepare(sql) {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map([], |row| {
            let mut g = Self::row_to_game(row)?;
            g.profile_name = row.get("profile_name").ok();
            Ok(g)
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    pub fn add_game(
        &self,
        name: &str,
        exe_path: &str,
        exe_name: &str,
        profile_id: Option<i64>,
        source: &str,
    ) -> Result<GameEntry, String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO games(name, exe_path, exe_name, profile_id, created_at, source)
             VALUES(?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(exe_path) DO UPDATE SET name = excluded.name, profile_id = COALESCE(excluded.profile_id, games.profile_id)",
            params![name, exe_path, exe_name, profile_id, now_ts(), source],
        )
        .map_err(|e| format!("add_game failed: {e}"))?;
        let id: i64 = conn
            .query_row("SELECT id FROM games WHERE exe_path = ?1", params![exe_path], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        drop(conn);
        self.get_game(id).ok_or_else(|| "game vanished".to_string())
    }

    pub fn get_game(&self, id: i64) -> Option<GameEntry> {
        let conn = self.conn.lock().ok()?;
        conn.query_row("SELECT * FROM games WHERE id = ?1", params![id], Self::row_to_game)
            .optional()
            .ok()
            .flatten()
    }

    pub fn find_game_by_exe_name(&self, exe_name: &str) -> Option<GameEntry> {
        let conn = self.conn.lock().ok()?;
        conn.query_row(
            "SELECT * FROM games WHERE lower(exe_name) = lower(?1) LIMIT 1",
            params![exe_name],
            Self::row_to_game,
        )
        .optional()
        .ok()
        .flatten()
    }

    pub fn update_game(&self, g: &GameEntry) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "UPDATE games SET name=?1, exe_path=?2, exe_name=?3, profile_id=?4, icon_path=?5 WHERE id=?6",
            params![g.name, g.exe_path, g.exe_name, g.profile_id, g.icon_path, g.id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_game(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute("DELETE FROM games WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn note_game_launch(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "UPDATE games SET last_played_at = ?1, launch_count = launch_count + 1 WHERE id = ?2",
            params![now_ts(), id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ------------------------------------------------------------------
    // Sessions
    // ------------------------------------------------------------------

    pub fn start_session(&self, game_id: Option<i64>, game_name: &str, mode: OptimizationMode) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO sessions(game_id, game_name, mode, started_at) VALUES(?1, ?2, ?3, ?4)",
            params![game_id, game_name, mode.key(), now_ts()],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }

    pub fn finish_session(
        &self,
        id: i64,
        avg_cpu: f32,
        peak_cpu: f32,
        avg_ram: f32,
        peak_ram: f32,
        avg_gpu: Option<f32>,
        actions_applied: i64,
        restored_count: i64,
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "UPDATE sessions SET ended_at=?1, avg_cpu=?2, peak_cpu=?3, avg_ram=?4, peak_ram=?5, avg_gpu=?6,
             actions_applied=?7, restored_count=?8 WHERE id=?9",
            params![
                now_ts(),
                avg_cpu,
                peak_cpu,
                avg_ram,
                peak_ram,
                avg_gpu,
                actions_applied,
                restored_count,
                id
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_sessions(&self, limit: i64) -> Vec<SessionReport> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare(
            "SELECT * FROM sessions ORDER BY started_at DESC LIMIT ?1",
        ) {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map(params![limit], |row| {
            let mode: String = row.get("mode")?;
            let started: i64 = row.get("started_at")?;
            let ended: Option<i64> = row.get("ended_at")?;
            Ok(SessionReport {
                id: row.get("id")?,
                game_id: row.get("game_id")?,
                game_name: row.get("game_name")?,
                mode: OptimizationMode::from_key(&mode),
                started_at: started,
                ended_at: ended,
                duration_secs: ended.unwrap_or(now_ts()) - started,
                avg_cpu: row.get("avg_cpu")?,
                peak_cpu: row.get("peak_cpu")?,
                avg_ram_percent: row.get("avg_ram")?,
                peak_ram_percent: row.get("peak_ram")?,
                avg_gpu: row.get("avg_gpu")?,
                actions_applied: row.get("actions_applied")?,
                restored_count: row.get("restored_count")?,
                notes: row.get("notes")?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    // ------------------------------------------------------------------
    // Change journal (restoration engine)
    // ------------------------------------------------------------------

    pub fn insert_change(&self, c: &ChangeRecord) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO changes(pid, process_name, exe_path, process_start_time, setting, original_value,
                                 new_value, reason, session_id, applied_at)
             VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                c.pid,
                c.process_name,
                c.exe_path,
                c.process_start_time as i64,
                c.setting,
                c.original_value,
                c.new_value,
                c.reason,
                c.session_id,
                c.applied_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }

    pub fn mark_change_restored(&self, id: i64, status: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "UPDATE changes SET restored_at = ?1, restore_status = ?2 WHERE id = ?3",
            params![now_ts(), status, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn pending_changes(&self) -> Vec<ChangeRecord> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare("SELECT * FROM changes WHERE restored_at IS NULL ORDER BY id") {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map([], Self::row_to_change);
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    pub fn list_changes(&self, limit: i64) -> Vec<ChangeRecord> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare("SELECT * FROM changes ORDER BY id DESC LIMIT ?1") {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map(params![limit], Self::row_to_change);
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    fn row_to_change(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChangeRecord> {
        Ok(ChangeRecord {
            id: row.get("id")?,
            pid: row.get("pid")?,
            process_name: row.get("process_name")?,
            exe_path: row.get("exe_path")?,
            process_start_time: row.get::<_, i64>("process_start_time")? as u64,
            setting: row.get("setting")?,
            original_value: row.get("original_value")?,
            new_value: row.get("new_value")?,
            reason: row.get("reason")?,
            session_id: row.get("session_id")?,
            applied_at: row.get("applied_at")?,
            restored_at: row.get("restored_at")?,
            restore_status: row.get("restore_status")?,
        })
    }

    // ------------------------------------------------------------------
    // Logs
    // ------------------------------------------------------------------

    pub fn log(&self, kind: &str, target: &str, detail: &str, result: &str) {
        if let Ok(conn) = self.conn.lock() {
            let _ = conn.execute(
                "INSERT INTO logs(ts, kind, target, detail, result) VALUES(?1, ?2, ?3, ?4, ?5)",
                params![now_ts(), kind, target, detail, result],
            );
            // Keep the log table bounded.
            let _ = conn.execute(
                "DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY id DESC LIMIT 2000)",
                [],
            );
        }
    }

    pub fn list_logs(&self, limit: i64) -> Vec<LogEntry> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare("SELECT * FROM logs ORDER BY id DESC LIMIT ?1") {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map(params![limit], |row| {
            Ok(LogEntry {
                id: row.get("id")?,
                ts: row.get("ts")?,
                kind: row.get("kind")?,
                target: row.get("target")?,
                detail: row.get("detail")?,
                result: row.get("result")?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    // ------------------------------------------------------------------
    // Benchmarks
    // ------------------------------------------------------------------

    pub fn insert_benchmark(&self, run: &BenchmarkRun, samples: &[BenchmarkSample]) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO benchmarks(label, mode, game_name, started_at, duration_secs, sample_count, avg_cpu, avg_ram,
                                    avg_gpu, fps_avg, fps_low_1, frame_time_ms, background_processes, notes, reliable)
             VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)",
            params![
                run.label,
                run.mode.key(),
                run.game_name,
                run.started_at,
                run.duration_secs,
                run.sample_count as i64,
                run.avg_cpu,
                run.avg_ram_percent,
                run.avg_gpu,
                run.fps_avg,
                run.fps_low_1,
                run.frame_time_ms,
                run.background_processes as i64,
                run.notes,
                if run.reliable { 1 } else { 0 }
            ],
        )
        .map_err(|e| e.to_string())?;
        let run_id = conn.last_insert_rowid();
        for s in samples {
            conn.execute(
                "INSERT INTO benchmark_samples(run_id, ts, cpu, ram, gpu, gpu_mem, fps, fps_low, frame_time, bg_processes, bg_cpu)
                 VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
                params![
                    run_id,
                    s.ts,
                    s.cpu_percent,
                    s.ram_percent,
                    s.gpu_percent,
                    s.gpu_mem_bytes.map(|v| v as i64),
                    s.fps_avg,
                    s.fps_low_1,
                    s.frame_time_ms,
                    s.background_processes as i64,
                    s.background_cpu_percent
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(run_id)
    }

    pub fn list_benchmarks(&self, limit: i64) -> Vec<BenchmarkRun> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare("SELECT * FROM benchmarks ORDER BY started_at DESC LIMIT ?1") {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map(params![limit], |row| {
            let mode: String = row.get("mode")?;
            Ok(BenchmarkRun {
                id: row.get("id")?,
                label: row.get("label")?,
                mode: OptimizationMode::from_key(&mode),
                game_name: row.get("game_name")?,
                started_at: row.get("started_at")?,
                duration_secs: row.get("duration_secs")?,
                sample_count: row.get::<_, i64>("sample_count")? as usize,
                avg_cpu: row.get("avg_cpu")?,
                avg_ram_percent: row.get("avg_ram")?,
                avg_gpu: row.get("avg_gpu")?,
                fps_avg: row.get("fps_avg")?,
                fps_low_1: row.get("fps_low_1")?,
                frame_time_ms: row.get("frame_time_ms")?,
                background_processes: row.get::<_, i64>("background_processes")? as usize,
                notes: row.get("notes")?,
                reliable: row.get::<_, i64>("reliable")? != 0,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    pub fn benchmark_samples(&self, run_id: i64) -> Vec<BenchmarkSample> {
        let Ok(conn) = self.conn.lock() else { return vec![] };
        let mut stmt = match conn.prepare("SELECT * FROM benchmark_samples WHERE run_id = ?1 ORDER BY ts") {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        let rows = stmt.query_map(params![run_id], |row| {
            Ok(BenchmarkSample {
                ts: row.get("ts")?,
                cpu_percent: row.get("cpu")?,
                ram_percent: row.get("ram")?,
                gpu_percent: row.get("gpu")?,
                gpu_mem_bytes: row.get::<_, Option<i64>>("gpu_mem")?.map(|v| v as u64),
                fps_avg: row.get("fps")?,
                fps_low_1: row.get("fps_low")?,
                frame_time_ms: row.get("frame_time")?,
                background_processes: row.get::<_, i64>("bg_processes")? as usize,
                background_cpu_percent: row.get("bg_cpu")?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => vec![],
        }
    }

    pub fn delete_benchmark(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "db lock poisoned".to_string())?;
        conn.execute("DELETE FROM benchmark_samples WHERE run_id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM benchmarks WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::NewProfile;

    fn temp_db(name: &str) -> Database {
        let path = std::env::temp_dir().join(format!("rasti_test_{}_{}.db", name, std::process::id()));
        let _ = std::fs::remove_file(&path);
        Database::open(&path).expect("open db")
    }

    #[test]
    fn settings_roundtrip() {
        let db = temp_db("settings");
        db.set_setting("language", "fa").unwrap();
        assert_eq!(db.get_setting("language").as_deref(), Some("fa"));
        db.set_setting("language", "en").unwrap();
        assert_eq!(db.get_setting("language").as_deref(), Some("en"));
        assert!(db.get_setting("missing").is_none());
    }

    #[test]
    fn profile_lifecycle() {
        let db = temp_db("profiles");
        let p = db
            .create_profile(&NewProfile {
                name: "Test".into(),
                mode: OptimizationMode::Balanced,
                targets: vec!["chrome.exe".into()],
                overlays: vec!["discord".into()],
                auto_apply: true,
                notes: String::new(),
            })
            .unwrap();
        assert_eq!(p.targets, vec!["chrome.exe".to_string()]);
        db.set_default_profile(p.id).unwrap();
        assert_eq!(db.default_profile().unwrap().id, p.id);
        // default profiles are protected from deletion and the error is reported
        assert!(db.delete_profile(p.id).is_err());
        assert!(db.get_profile(p.id).is_some());
    }

    #[test]
    fn game_lifecycle() {
        let db = temp_db("games");
        let g = db.add_game("Counter-Strike 2", r"D:\Steam\cs2.exe", "cs2.exe", None, "manual").unwrap();
        assert_eq!(g.exe_name, "cs2.exe");
        assert!(db.find_game_by_exe_name("CS2.EXE").is_some());
        db.note_game_launch(g.id).unwrap();
        let g2 = db.get_game(g.id).unwrap();
        assert_eq!(g2.launch_count, 1);
        db.delete_game(g.id).unwrap();
        assert!(db.get_game(g.id).is_none());
    }

    #[test]
    fn change_journal_roundtrip() {
        let db = temp_db("changes");
        let id = db
            .insert_change(&ChangeRecord {
                id: 0,
                pid: 4242,
                process_name: "chrome.exe".into(),
                exe_path: None,
                process_start_time: 123,
                setting: "priority_class".into(),
                original_value: "normal".into(),
                new_value: "below_normal".into(),
                reason: "balanced mode".into(),
                session_id: Some(1),
                applied_at: now_ts(),
                restored_at: None,
                restore_status: None,
            })
            .unwrap();
        assert_eq!(db.pending_changes().len(), 1);
        db.mark_change_restored(id, "restored").unwrap();
        assert!(db.pending_changes().is_empty());
    }

    #[test]
    fn session_lifecycle() {
        let db = temp_db("sessions");
        let id = db.start_session(None, "Test Game", OptimizationMode::Safe).unwrap();
        db.finish_session(id, 12.0, 40.0, 55.0, 60.0, Some(30.0), 2, 2).unwrap();
        let list = db.list_sessions(10);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].game_name, "Test Game");
        assert_eq!(list[0].actions_applied, 2);
    }
}
