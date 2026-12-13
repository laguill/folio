#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use folio_core::Page;
use std::path::PathBuf;
use tauri::Manager;

/// The single v1 page. A file picker and safe writes arrive with F3.2.
fn page_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("page.folio.json"))
}

#[tauri::command]
fn save_page(app: tauri::AppHandle, page: Page) -> Result<String, String> {
    let path = page_file(&app)?;
    if path.exists() {
        let existing = std::fs::read_to_string(&path).map_err(|error| error.to_string())?;
        if let Err(error) = Page::from_json(&existing) {
            return Err(format!("refusing to overwrite an unreadable page: {error}"));
        }
    }
    let json = page.to_json().map_err(|error| error.to_string())?;
    std::fs::write(&path, json).map_err(|error| error.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
fn load_page(app: tauri::AppHandle) -> Result<Option<Page>, String> {
    let path = page_file(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let json = std::fs::read_to_string(&path).map_err(|error| error.to_string())?;
    Page::from_json(&json)
        .map(Some)
        .map_err(|error| error.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_page, load_page])
        .run(tauri::generate_context!())
        .expect("failed to run Folio");
}
