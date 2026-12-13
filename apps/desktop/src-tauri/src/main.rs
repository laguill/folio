#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use folio_core::Page;
use std::path::PathBuf;
use tauri::Manager;

#[cfg(target_os = "linux")]
use tauri::Emitter;

/// Starts the evdev reader and forwards every completed sample to the canvas.
///
/// WebKitGTK drops the stylus pressure, so this is the only source of a varying width. A
/// missing or unreadable device is handled inside `folio-pen`: one log line, pointer fallback.
#[cfg(target_os = "linux")]
fn start_pen(app: &tauri::AppHandle) {
    let handle = app.clone();
    folio_pen::start(move |sample| {
        let _ = handle.emit("pen-sample", sample);
    });
}

/// The single v1 page. A file picker and safe writes arrive with F3.2.
fn page_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("page.folio"))
}

#[tauri::command]
fn save_page(app: tauri::AppHandle, page: Page) -> Result<String, String> {
    let path = page_file(&app)?;
    if path.exists() {
        let existing = std::fs::read(&path).map_err(|error| error.to_string())?;
        if let Err(error) = Page::from_bytes(&existing) {
            return Err(format!("refusing to overwrite an unreadable page: {error}"));
        }
    }
    let bytes = page.to_bytes().map_err(|error| error.to_string())?;
    std::fs::write(&path, bytes).map_err(|error| error.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
fn load_page(app: tauri::AppHandle) -> Result<Option<Page>, String> {
    let path = page_file(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let bytes = std::fs::read(&path).map_err(|error| error.to_string())?;
    Page::from_bytes(&bytes)
        .map(Some)
        .map_err(|error| error.to_string())
}

/// True when the shell was started with `FOLIO_WATCH=1`.
///
/// The watch mode is the shell's only debug surface: an agent reads the canvas through the
/// process output, and each finished stroke is saved, so no button press is needed.
#[tauri::command]
fn watch_enabled() -> bool {
    std::env::var("FOLIO_WATCH").is_ok_and(|value| value == "1")
}

/// Prints one canvas line on the process output, and nothing when the watch mode is off.
#[tauri::command]
fn watch(line: String) {
    if watch_enabled() {
        println!("folio-watch {line}");
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|_app| {
            #[cfg(target_os = "linux")]
            start_pen(_app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            save_page,
            load_page,
            watch_enabled,
            watch
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Folio");
}
