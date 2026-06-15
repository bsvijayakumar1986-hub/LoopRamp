//! Loop Ramp — Tauri Application Core
//!
//! This module provides the Rust bridge between the React frontend and the Go execution engine.
//! It handles:
//! - Process lifecycle management (spawning/killing the Go engine binary)
//! - SQLite database operations for test plans and run history
//! - File system operations for import/export
//! - IPC command registration for the Tauri webview

mod commands;

use tauri::Manager;

/// Application state shared across all Tauri commands.
pub struct AppState {
    /// Engine process handle (None when not running)
    pub engine_process: std::sync::Mutex<Option<std::process::Child>>,
    /// Engine status
    pub engine_status: std::sync::Mutex<EngineStatus>,
}

/// Represents the current state of the Go execution engine.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(tag = "state")]
pub enum EngineStatus {
    #[serde(rename = "not_started")]
    NotStarted,
    #[serde(rename = "starting")]
    Starting,
    #[serde(rename = "running")]
    Running {
        #[serde(rename = "runId")]
        run_id: String,
        #[serde(rename = "startedAt")]
        started_at: i64,
    },
    #[serde(rename = "stopping")]
    Stopping,
    #[serde(rename = "stopped")]
    Stopped,
    #[serde(rename = "error")]
    Error { message: String },
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .manage(AppState {
            engine_process: std::sync::Mutex::new(None),
            engine_status: std::sync::Mutex::new(EngineStatus::NotStarted),
        })
        .invoke_handler(tauri::generate_handler![
            commands::engine::start_engine,
            commands::engine::stop_engine,
            commands::engine::get_engine_status,
            commands::plans::save_test_plan,
            commands::plans::list_test_plans,
            commands::plans::get_test_plan,
            commands::plans::delete_test_plan,
        ])
        .setup(|app| {
            // Ensure data directory exists
            let app_data_dir = app.path().app_data_dir().expect("failed to resolve app data dir");
            std::fs::create_dir_all(&app_data_dir).ok();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Loop Ramp");
}
