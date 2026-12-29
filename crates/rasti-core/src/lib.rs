//! RASTI BOOST core engine.
//!
//! This crate contains every piece of system-level logic. It has no dependency
//! on Tauri so it can be unit-tested on its own and reused from a CLI.

pub mod benchmark_engine;
pub mod configuration;
pub mod cpu_optimizer;
pub mod database;
pub mod engine;
pub mod game_detector;
pub mod overlay_detector;
pub mod power_plan;
pub mod process_classifier;
pub mod process_manager;
pub mod process_protection;
pub mod ram_manager;
pub mod restoration_engine;
pub mod security;
pub mod telemetry;
pub mod types;
pub mod winapi;
