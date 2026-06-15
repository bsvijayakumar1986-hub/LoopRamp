//! Engine process management commands.
//!
//! These commands handle the lifecycle of the Go execution engine binary:
//! - Starting the engine with a test plan configuration
//! - Stopping the engine gracefully (SIGTERM → wait → SIGKILL)
//! - Querying the current engine status

use crate::{AppState, EngineStatus};
use std::process::Command;
use tauri::State;

/// Start the Go execution engine with the given configuration.
///
/// # Security
/// - The engine binary path is resolved from the app bundle, not user input
/// - Config path is validated to exist before spawning
/// - Only localhost binding is used for the metrics server
#[tauri::command]
pub async fn start_engine(
    config_path: String,
    metrics_port: Option<u16>,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let mut process_guard = state
        .engine_process
        .lock()
        .map_err(|e| format!("Failed to acquire process lock: {}", e))?;

    if process_guard.is_some() {
        return Err("Engine is already running. Stop it first.".to_string());
    }

    // Validate config file exists
    if !std::path::Path::new(&config_path).exists() {
        return Err(format!("Config file not found: {}", config_path));
    }

    let port = metrics_port.unwrap_or(7700);

    // Validate port range (non-privileged ports only)
    if port < 1024 {
        return Err("Metrics port must be >= 1024 (non-privileged)".to_string());
    }

    // Update status to starting
    {
        let mut status = state
            .engine_status
            .lock()
            .map_err(|e| format!("Failed to acquire status lock: {}", e))?;
        *status = EngineStatus::Starting;
    }

    // Resolve engine binary path
    let engine_path = resolve_engine_path()?;

    // Spawn the engine process
    // IMPORTANT: Use Stdio::null() for stdout/stderr to prevent pipe buffer deadlock.
    // The Go engine logs to stderr via zap. If we pipe it and never read, the OS buffer
    // fills (~64KB) and the engine blocks on writes, hanging silently.
    let child = Command::new(&engine_path)
        .arg("run")
        .arg("--config")
        .arg(&config_path)
        .arg("--metrics-port")
        .arg(port.to_string())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to start engine: {}", e))?;

    let run_id = uuid::Uuid::new_v4().to_string();
    let started_at = chrono::Utc::now().timestamp_millis();

    *process_guard = Some(child);

    // Update status to running
    {
        let mut status = state
            .engine_status
            .lock()
            .map_err(|e| format!("Failed to acquire status lock: {}", e))?;
        *status = EngineStatus::Running {
            run_id: run_id.clone(),
            started_at,
        };
    }

    Ok(run_id)
}

/// Stop the Go execution engine gracefully.
///
/// Strategy: Send interrupt signal → wait up to 5 seconds → force kill.
/// This allows the Go engine to complete in-flight requests and write results.
#[tauri::command]
pub async fn stop_engine(state: State<'_, AppState>) -> Result<(), String> {
    let mut process_guard = state
        .engine_process
        .lock()
        .map_err(|e| format!("Failed to acquire process lock: {}", e))?;

    let mut child = match process_guard.take() {
        Some(child) => child,
        None => return Err("Engine is not running".to_string()),
    };

    // Update status
    {
        let mut status = state
            .engine_status
            .lock()
            .map_err(|e| format!("Failed to acquire status lock: {}", e))?;
        *status = EngineStatus::Stopping;
    }

    // Graceful shutdown: attempt to let the process exit on its own first.
    // On Windows, there's no SIGTERM equivalent for console apps without a console,
    // so we use kill() after a brief wait. On Unix, we'd send SIGTERM.
    //
    // Strategy: Try wait with timeout, then force kill.
    let shutdown_result = graceful_shutdown(&mut child);

    if let Err(e) = shutdown_result {
        eprintln!("Warning during engine shutdown: {}", e);
    }

    // Update status to stopped
    {
        let mut status = state
            .engine_status
            .lock()
            .map_err(|e| format!("Failed to acquire status lock: {}", e))?;
        *status = EngineStatus::Stopped;
    }

    Ok(())
}

/// Get the current engine status.
#[tauri::command]
pub async fn get_engine_status(state: State<'_, AppState>) -> Result<EngineStatus, String> {
    let status = state
        .engine_status
        .lock()
        .map_err(|e| format!("Failed to acquire status lock: {}", e))?;
    Ok(status.clone())
}

/// Attempt graceful shutdown: wait briefly for natural exit, then force kill.
fn graceful_shutdown(child: &mut std::process::Child) -> Result<(), String> {
    // First, check if the process has already exited
    match child.try_wait() {
        Ok(Some(_)) => return Ok(()), // Already exited
        Ok(None) => {}                // Still running
        Err(e) => return Err(format!("Failed to check process status: {}", e)),
    }

    // On Windows: TerminateProcess is the only reliable option for non-console processes.
    // On Unix: We'd send SIGTERM here. For now, give a brief grace period then kill.
    // The Go engine handles SIGINT/SIGTERM for graceful shutdown.
    #[cfg(unix)]
    {
        // Send SIGTERM for graceful shutdown
        unsafe {
            libc::kill(child.id() as i32, libc::SIGTERM);
        }
    }

    // Wait up to 5 seconds for graceful exit
    for _ in 0..50 {
        std::thread::sleep(std::time::Duration::from_millis(100));
        match child.try_wait() {
            Ok(Some(_)) => return Ok(()), // Exited gracefully
            Ok(None) => continue,         // Still running
            Err(e) => return Err(format!("Wait error: {}", e)),
        }
    }

    // Force kill after timeout
    match child.kill() {
        Ok(_) => {
            let _ = child.wait();
            Ok(())
        }
        Err(e) => {
            // Process may have exited between try_wait and kill
            let _ = child.wait();
            Err(format!("Kill failed (process may have already exited): {}", e))
        }
    }
}

/// Resolve the path to the Go engine binary.
fn resolve_engine_path() -> Result<String, String> {
    let candidates = vec![
        "engine/bin/loopramp.exe",
        "engine/bin/loopramp",
        "../engine/bin/loopramp.exe",
        "../engine/bin/loopramp",
    ];

    for candidate in &candidates {
        if std::path::Path::new(candidate).exists() {
            return Ok(candidate.to_string());
        }
    }

    Err(
        "Engine binary not found. Build it with: cd engine && go build -o bin/loopramp ./cmd/loopramp"
            .to_string(),
    )
}
