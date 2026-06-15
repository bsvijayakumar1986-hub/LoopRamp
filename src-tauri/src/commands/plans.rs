//! Test plan CRUD commands.
//!
//! These commands manage test plan persistence using the local file system.
//! Plans are stored as individual JSON files in the app data directory.

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

/// Summary of a test plan for list views.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestPlanSummary {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub tags: Vec<String>,
}

/// Save a test plan to persistent storage.
///
/// # Security
/// - Plan JSON is validated before writing
/// - File paths are constructed from the app data directory (no path traversal)
/// - Plan ID is validated as a UUID to prevent injection
#[tauri::command]
pub async fn save_test_plan(
    plan_json: String,
    app_handle: AppHandle,
) -> Result<String, String> {
    // Parse and validate the JSON
    let plan: serde_json::Value =
        serde_json::from_str(&plan_json).map_err(|e| format!("Invalid JSON: {}", e))?;

    // Extract and validate ID
    let id = plan
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or("Test plan must have an 'id' field")?;

    // Validate ID is a UUID (prevents path traversal attacks)
    uuid::Uuid::parse_str(id).map_err(|_| "Test plan ID must be a valid UUID")?;

    // Resolve storage path
    let plans_dir = get_plans_dir(&app_handle)?;
    std::fs::create_dir_all(&plans_dir)
        .map_err(|e| format!("Failed to create plans directory: {}", e))?;

    let file_path = plans_dir.join(format!("{}.json", id));

    // Write atomically (write to temp file, then rename)
    let temp_path = plans_dir.join(format!("{}.json.tmp", id));
    std::fs::write(&temp_path, &plan_json)
        .map_err(|e| format!("Failed to write plan file: {}", e))?;
    std::fs::rename(&temp_path, &file_path)
        .map_err(|e| format!("Failed to finalize plan file: {}", e))?;

    Ok(id.to_string())
}

/// List all saved test plans.
#[tauri::command]
pub async fn list_test_plans(app_handle: AppHandle) -> Result<Vec<TestPlanSummary>, String> {
    let plans_dir = get_plans_dir(&app_handle)?;

    if !plans_dir.exists() {
        return Ok(Vec::new());
    }

    let mut summaries = Vec::new();

    let entries = std::fs::read_dir(&plans_dir)
        .map_err(|e| format!("Failed to read plans directory: {}", e))?;

    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };

        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }

        // Skip temp files
        if path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.ends_with(".tmp"))
            .unwrap_or(false)
        {
            continue;
        }

        match std::fs::read_to_string(&path) {
            Ok(content) => {
                if let Ok(plan) = serde_json::from_str::<serde_json::Value>(&content) {
                    let summary = TestPlanSummary {
                        id: plan
                            .get("id")
                            .and_then(|v| v.as_str())
                            .unwrap_or_default()
                            .to_string(),
                        name: plan
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Untitled")
                            .to_string(),
                        description: plan
                            .get("description")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string()),
                        created_at: plan
                            .get("metadata")
                            .and_then(|m| m.get("createdAt"))
                            .and_then(|v| v.as_i64())
                            .unwrap_or(0),
                        updated_at: plan
                            .get("metadata")
                            .and_then(|m| m.get("updatedAt"))
                            .and_then(|v| v.as_i64())
                            .unwrap_or(0),
                        tags: plan
                            .get("metadata")
                            .and_then(|m| m.get("tags"))
                            .and_then(|v| v.as_array())
                            .map(|arr| {
                                arr.iter()
                                    .filter_map(|v| v.as_str().map(|s| s.to_string()))
                                    .collect()
                            })
                            .unwrap_or_default(),
                    };
                    summaries.push(summary);
                }
            }
            Err(_) => continue,
        }
    }

    // Sort by updated_at descending (most recent first)
    summaries.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));

    Ok(summaries)
}

/// Get a single test plan by ID.
#[tauri::command]
pub async fn get_test_plan(id: String, app_handle: AppHandle) -> Result<String, String> {
    // Validate ID is a UUID (prevents path traversal)
    uuid::Uuid::parse_str(&id).map_err(|_| "Invalid plan ID")?;

    let plans_dir = get_plans_dir(&app_handle)?;
    let file_path = plans_dir.join(format!("{}.json", id));

    std::fs::read_to_string(&file_path).map_err(|_| format!("Test plan not found: {}", id))
}

/// Delete a test plan by ID.
#[tauri::command]
pub async fn delete_test_plan(id: String, app_handle: AppHandle) -> Result<(), String> {
    // Validate ID is a UUID (prevents path traversal)
    uuid::Uuid::parse_str(&id).map_err(|_| "Invalid plan ID")?;

    let plans_dir = get_plans_dir(&app_handle)?;
    let file_path = plans_dir.join(format!("{}.json", id));

    if file_path.exists() {
        std::fs::remove_file(&file_path)
            .map_err(|e| format!("Failed to delete plan: {}", e))?;
    }

    Ok(())
}

/// Get the plans storage directory path.
fn get_plans_dir(app_handle: &AppHandle) -> Result<std::path::PathBuf, String> {
    let app_data_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {}", e))?;
    Ok(app_data_dir.join("plans"))
}
