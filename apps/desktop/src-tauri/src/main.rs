#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::Engine;
use folio_core::{AnnotationSession, Page};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[cfg(target_os = "linux")]
mod flatpak;
mod markdown;

const PAGE_FILE_NAME: &str = "page.folio";
const SETTINGS_FILE_NAME: &str = "settings.json";
const OVERLAY_LABEL: &str = "overlay";
const ANNOTATION_DIR_NAME: &str = "annotations";
const ANNOTATION_FILE_NAME: &str = "session.json";
const SHOW_HIDE_SHORTCUT: &str = "CommandOrControl+Shift+A";
const MODE_SHORTCUT: &str = "CommandOrControl+Shift+D";

/// Starts the evdev readers and forwards every pen sample and tablet button edge to the canvas.
///
/// WebKitGTK drops the stylus pressure, so this is the only source of a varying width, and the
/// express keys only exist on the Linux sequence of events. A missing or unreadable device is
/// handled inside `folio-pen`: one log line, pointer fallback.
#[cfg(target_os = "linux")]
fn start_pen(app: &tauri::AppHandle) {
    let handle = app.clone();
    let buttons = app.clone();
    folio_pen::start(
        move |sample| {
            let _ = handle.emit("pen-sample", sample);
        },
        move |button| {
            let _ = buttons.emit("tablet-button", button);
        },
    );
}

/// Machine-local preferences. The page never carries its own destination.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Preferences {
    #[serde(default)]
    default_folder: Option<String>,
    #[serde(default)]
    locale: Option<String>,
    #[serde(default)]
    annotations: AnnotationPreferences,
}

/// Overlay preferences. Both options are off by default: the overlay is
/// ephemeral and recordable until the user explicitly changes it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AnnotationPreferences {
    #[serde(default)]
    persist: bool,
    #[serde(default)]
    exclude_from_capture: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum OverlayMode {
    #[default]
    Drawing,
    ClickThrough,
}

#[derive(Debug, Default)]
struct OverlayState {
    mode: Mutex<OverlayMode>,
    shortcut_errors: Mutex<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutInfo {
    show_hide: String,
    toggle_mode: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct OverlayInfo {
    visible: bool,
    mode: OverlayMode,
    persist: bool,
    exclude_from_capture: bool,
    capture_exclusion_supported: bool,
    platform: String,
    shortcuts: ShortcutInfo,
    shortcut_errors: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportResult {
    png_path: String,
    json_path: String,
}

fn settings_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;
    Ok(dir.join(SETTINGS_FILE_NAME))
}

fn read_preferences(path: &Path) -> Result<Preferences, String> {
    match fs::read_to_string(path) {
        Ok(json) => serde_json::from_str(&json)
            .map_err(|error| format!("could not read {}: {error}", path.display())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(Preferences::default()),
        Err(error) => Err(format!("could not read {}: {error}", path.display())),
    }
}

fn load_stored_preferences(app: &tauri::AppHandle) -> Result<Preferences, String> {
    read_preferences(&settings_file(app)?)
}

fn write_preferences(path: &Path, preferences: &Preferences) -> Result<(), String> {
    if path.exists() {
        // Refuse to overwrite a file we could not parse.
        read_preferences(path)?;
    }
    let parent = path
        .parent()
        .ok_or_else(|| format!("{} has no parent folder", path.display()))?;
    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    let json = serde_json::to_string_pretty(preferences).map_err(|error| error.to_string())?;
    fs::write(path, json).map_err(|error| error.to_string())
}

fn save_stored_preferences(
    app: &tauri::AppHandle,
    preferences: &Preferences,
) -> Result<(), String> {
    write_preferences(&settings_file(app)?, preferences)
}

fn validate_folder(folder: Option<String>) -> Result<Option<String>, String> {
    let Some(folder) = folder else {
        return Ok(None);
    };
    if folder.trim().is_empty() {
        return Ok(None);
    }
    let path = PathBuf::from(&folder);
    if path.exists() && !path.is_dir() {
        return Err(format!("{} is not a folder", path.display()));
    }
    Ok(Some(folder))
}

/// Resolves the folder for this save or load: session folder, then persisted
/// default, then the existing app-data location.
fn page_file(app: &tauri::AppHandle, folder: Option<String>) -> Result<PathBuf, String> {
    let requested = validate_folder(folder)?;
    let dir = if let Some(folder) = requested {
        PathBuf::from(folder)
    } else if let Some(folder) = load_stored_preferences(app)?.default_folder {
        PathBuf::from(folder)
    } else {
        app.path()
            .app_data_dir()
            .map_err(|error| error.to_string())?
    };

    if dir.exists() && !dir.is_dir() {
        return Err(format!("{} is not a folder", dir.display()));
    }
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join(PAGE_FILE_NAME))
}

fn overlay_window(app: &tauri::AppHandle) -> Result<tauri::WebviewWindow, String> {
    app.get_webview_window(OVERLAY_LABEL)
        .ok_or_else(|| "the annotation overlay window is unavailable".to_owned())
}

fn set_overlay_mode_impl(app: &tauri::AppHandle, mode: OverlayMode) -> Result<(), String> {
    let window = overlay_window(app)?;
    window
        .set_ignore_cursor_events(mode == OverlayMode::ClickThrough)
        .map_err(|error| error.to_string())?;
    *app.state::<OverlayState>().mode.lock().unwrap() = mode;
    let _ = app.emit("overlay-mode", mode);
    Ok(())
}

fn show_overlay_impl(app: &tauri::AppHandle) -> Result<bool, String> {
    let window = overlay_window(app)?;
    // A visible overlay that ignored clicks would be hard to recover without
    // the shortcut. Always show it in drawing mode.
    set_overlay_mode_impl(app, OverlayMode::Drawing)?;
    cover_monitor(&window)?;
    window.show().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())?;
    let _ = app.emit("overlay-visibility", true);
    Ok(true)
}

/// Stretches the overlay over the monitor it belongs to.
///
/// `maximized: true` in the configuration is not honoured on Wayland, where the window opened in
/// a small frame instead of covering the screen, so the geometry is set explicitly when the
/// overlay is shown. Fullscreen is avoided on purpose: some compositors paint a fullscreen
/// window opaque, which would hide the very screen the user wants to annotate.
fn cover_monitor(window: &tauri::WebviewWindow) -> Result<(), String> {
    let Some(monitor) = window
        .current_monitor()
        .map_err(|error| error.to_string())?
    else {
        return Ok(());
    };
    window
        .set_position(tauri::Position::Physical(*monitor.position()))
        .map_err(|error| error.to_string())?;
    window
        .set_size(tauri::Size::Physical(*monitor.size()))
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn hide_overlay_impl(app: &tauri::AppHandle) -> Result<bool, String> {
    let window = overlay_window(app)?;
    window.hide().map_err(|error| error.to_string())?;
    let _ = app.emit("overlay-visibility", false);
    Ok(false)
}

fn toggle_overlay_impl(app: &tauri::AppHandle) -> Result<bool, String> {
    if overlay_window(app)?.is_visible().unwrap_or(false) {
        hide_overlay_impl(app)
    } else {
        show_overlay_impl(app)
    }
}

fn toggle_mode_from_shortcut(app: &tauri::AppHandle) -> Result<(), String> {
    if !overlay_window(app)?.is_visible().unwrap_or(false) {
        return show_overlay_impl(app).map(|_| ());
    }
    let current = *app.state::<OverlayState>().mode.lock().unwrap();
    let next = match current {
        OverlayMode::Drawing => OverlayMode::ClickThrough,
        OverlayMode::ClickThrough => OverlayMode::Drawing,
    };
    set_overlay_mode_impl(app, next)
}

fn display_shortcut(shortcut: &str) -> String {
    shortcut.replace("CommandOrControl", "Ctrl")
}

/// The global-hotkey backend uses X11 on Linux. Probe the display first so a
/// Wayland-only session gets an honest shortcut status instead of a backend
/// that cannot deliver the registered keys.
#[cfg(target_os = "linux")]
fn global_shortcuts_available() -> bool {
    std::env::var_os("DISPLAY").is_some() && x11rb::connect(None).is_ok()
}

#[cfg(not(target_os = "linux"))]
fn global_shortcuts_available() -> bool {
    true
}

fn register_global_shortcuts(app: &tauri::AppHandle, available: bool) {
    if !available {
        *app.state::<OverlayState>().shortcut_errors.lock().unwrap() = vec![
            "global shortcuts need an X11 display; use the notebook and overlay buttons".to_owned(),
        ];
        return;
    }
    let mut errors = Vec::new();
    if let Err(error) =
        app.global_shortcut()
            .on_shortcut(SHOW_HIDE_SHORTCUT, |app, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    let _ = toggle_overlay_impl(app);
                }
            })
    {
        errors.push(format!("{SHOW_HIDE_SHORTCUT}: {error}"));
    }
    if let Err(error) = app
        .global_shortcut()
        .on_shortcut(MODE_SHORTCUT, |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let _ = toggle_mode_from_shortcut(app);
            }
        })
    {
        errors.push(format!("{MODE_SHORTCUT}: {error}"));
    }
    *app.state::<OverlayState>().shortcut_errors.lock().unwrap() = errors;
}

fn annotation_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join(ANNOTATION_DIR_NAME)
        .join(ANNOTATION_FILE_NAME))
}

fn read_annotation_session(path: &Path) -> Result<Option<AnnotationSession>, String> {
    match fs::read_to_string(path) {
        Ok(json) => AnnotationSession::from_json(&json)
            .map(Some)
            .map_err(|error| format!("could not read {}: {error}", path.display())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("could not read {}: {error}", path.display())),
    }
}

fn write_annotation_session(path: &Path, session: &AnnotationSession) -> Result<(), String> {
    if path.exists() {
        // Refuse to overwrite a session we could not parse.
        read_annotation_session(path)?;
    }
    let json = session.to_json().map_err(|error| error.to_string())?;
    let parent = path
        .parent()
        .ok_or_else(|| format!("{} has no parent folder", path.display()))?;
    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    fs::write(path, json).map_err(|error| error.to_string())
}

fn decode_png_data_url(data_url: &str) -> Result<Vec<u8>, String> {
    let payload = data_url
        .strip_prefix("data:image/png;base64,")
        .ok_or_else(|| "the annotation image must be a base64 PNG data URL".to_owned())?;
    base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|error| format!("could not decode the annotation PNG: {error}"))
}

fn export_annotations_to(
    path: &Path,
    png_data_url: &str,
    session: &AnnotationSession,
) -> Result<(String, String), String> {
    if !path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("png"))
    {
        return Err("the annotation image must end in .png".to_owned());
    }
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && !parent.is_dir() {
            return Err(format!("{} is not a folder", parent.display()));
        }
    }
    let json_path = path.with_extension("json");
    if json_path.exists() {
        // An explicit export may replace a readable session, never a corrupt one.
        read_annotation_session(&json_path)?;
    }
    let png = decode_png_data_url(png_data_url)?;
    let json = session.to_json().map_err(|error| error.to_string())?;
    fs::write(path, png).map_err(|error| error.to_string())?;
    fs::write(&json_path, json).map_err(|error| error.to_string())?;
    Ok((path.display().to_string(), json_path.display().to_string()))
}

#[cfg(target_os = "windows")]
fn apply_capture_exclusion(app: &tauri::AppHandle, enabled: bool) -> Result<(), String> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE,
    };

    let window = overlay_window(app)?;
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    let affinity = if enabled { WDA_EXCLUDEFROMCAPTURE } else { 0 };
    // SAFETY: `hwnd` belongs to the live overlay window and this call only changes
    // the display affinity of that window.
    let applied = unsafe { SetWindowDisplayAffinity(hwnd.0 as _, affinity) };
    if applied == 0 {
        Err(format!(
            "Windows could not set capture exclusion to {enabled}."
        ))
    } else {
        Ok(())
    }
}

#[cfg(not(target_os = "windows"))]
fn apply_capture_exclusion(_app: &tauri::AppHandle, enabled: bool) -> Result<(), String> {
    if enabled {
        Err("Capture exclusion is only supported on Windows.".to_owned())
    } else {
        Ok(())
    }
}

fn apply_stored_capture_exclusion(app: &tauri::AppHandle) {
    if !cfg!(target_os = "windows") {
        return;
    }
    if let Ok(preferences) = load_stored_preferences(app) {
        if preferences.annotations.exclude_from_capture {
            if let Err(error) = apply_capture_exclusion(app, true) {
                eprintln!("folio: {error}");
            }
        }
    }
}

#[tauri::command]
fn load_preferences(app: tauri::AppHandle) -> Result<Preferences, String> {
    load_stored_preferences(&app)
}

fn validate_locale(locale: &str) -> Result<String, String> {
    match locale {
        "en" | "fr" => Ok(locale.to_owned()),
        _ => Err(format!("unsupported locale: {locale}")),
    }
}

#[tauri::command]
fn set_default_folder(
    app: tauri::AppHandle,
    folder: Option<String>,
) -> Result<Preferences, String> {
    let default_folder = validate_folder(folder)?;
    let mut preferences = load_stored_preferences(&app)?;
    preferences.default_folder = default_folder;
    save_stored_preferences(&app, &preferences)?;
    Ok(preferences)
}

#[tauri::command]
fn set_locale(app: tauri::AppHandle, locale: String) -> Result<Preferences, String> {
    let locale = validate_locale(&locale)?;
    let mut preferences = load_stored_preferences(&app)?;
    preferences.locale = Some(locale);
    save_stored_preferences(&app, &preferences)?;
    Ok(preferences)
}

#[tauri::command]
fn is_flatpak() -> bool {
    cfg!(target_os = "linux") && std::env::var("FLATPAK_ID").as_deref() == Ok("com.laguill.folio")
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn flatpak_update(app: tauri::AppHandle) -> Result<(), String> {
    if !is_flatpak() {
        return Err("Not a Flatpak installation".into());
    }
    let handle = app.clone();
    app.run_on_main_thread(move || flatpak::request(handle))
        .map_err(|error| error.to_string())
}

fn replace_file(path: &Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let parent = path.parent().ok_or("Missing parent folder")?;
    let mut file = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    file.write_all(bytes).map_err(|e| e.to_string())?;
    match fs::metadata(path) {
        Ok(metadata) => file
            .as_file()
            .set_permissions(metadata.permissions())
            .map_err(|e| e.to_string())?,
        Err(e) if e.kind() == ErrorKind::NotFound => (),
        Err(e) => return Err(e.to_string()),
    }
    file.as_file().sync_all().map_err(|e| e.to_string())?;
    file.persist(path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn notebook_index(
    app: tauri::AppHandle,
    folder: Option<String>,
    expected: Option<String>,
    data: Option<String>,
) -> Result<(String, Option<String>), String> {
    let page = page_file(&app, folder)?;
    let path = page.with_file_name("folio-notebooks.json");
    let current = match fs::read_to_string(&path) {
        Ok(text) => Some(text),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.to_string()),
    };
    if let Some(text) = data {
        if current != expected {
            return Err("Notebook list changed on disk. Reopen Folio.".into());
        }
        replace_file(&path, text.as_bytes())?;
    }
    Ok((
        page.with_file_name("folio-pages")
            .to_string_lossy()
            .into_owned(),
        current,
    ))
}

#[tauri::command]
fn save_page(app: tauri::AppHandle, page: Page, folder: Option<String>) -> Result<String, String> {
    let path = page_file(&app, folder)?;
    if path.exists() {
        let existing = fs::read(&path).map_err(|error| error.to_string())?;
        if let Err(error) = Page::from_bytes(&existing) {
            return Err(format!("refusing to overwrite an unreadable page: {error}"));
        }
    }
    let bytes = page.to_bytes().map_err(|error| error.to_string())?;
    replace_file(&path, &bytes)?;
    Ok(path.display().to_string())
}

#[tauri::command]
fn load_page(app: tauri::AppHandle, folder: Option<String>) -> Result<Option<Page>, String> {
    let path = page_file(&app, folder)?;
    if !path.exists() {
        return Ok(None);
    }
    let bytes = fs::read(&path).map_err(|error| error.to_string())?;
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

#[tauri::command]
fn show_overlay(app: tauri::AppHandle) -> Result<bool, String> {
    show_overlay_impl(&app)
}

#[tauri::command]
fn hide_overlay(app: tauri::AppHandle) -> Result<bool, String> {
    hide_overlay_impl(&app)
}

#[tauri::command]
fn toggle_overlay(app: tauri::AppHandle) -> Result<bool, String> {
    toggle_overlay_impl(&app)
}

#[tauri::command]
fn set_overlay_mode(app: tauri::AppHandle, mode: OverlayMode) -> Result<(), String> {
    set_overlay_mode_impl(&app, mode)
}

#[tauri::command]
fn overlay_info(app: tauri::AppHandle) -> Result<OverlayInfo, String> {
    let window = overlay_window(&app)?;
    let preferences = load_stored_preferences(&app)?;
    let state = app.state::<OverlayState>();
    let capture_supported = cfg!(target_os = "windows");
    Ok(OverlayInfo {
        visible: window.is_visible().unwrap_or(false),
        mode: *state.mode.lock().unwrap(),
        persist: preferences.annotations.persist,
        exclude_from_capture: preferences.annotations.exclude_from_capture && capture_supported,
        capture_exclusion_supported: capture_supported,
        platform: std::env::consts::OS.to_owned(),
        shortcuts: ShortcutInfo {
            show_hide: display_shortcut(SHOW_HIDE_SHORTCUT),
            toggle_mode: display_shortcut(MODE_SHORTCUT),
        },
        shortcut_errors: state.shortcut_errors.lock().unwrap().clone(),
    })
}

#[tauri::command]
fn load_annotation_session(app: tauri::AppHandle) -> Result<Option<AnnotationSession>, String> {
    if !load_stored_preferences(&app)?.annotations.persist {
        return Ok(None);
    }
    read_annotation_session(&annotation_file(&app)?)
}

#[tauri::command]
fn save_annotation_session(
    app: tauri::AppHandle,
    session: AnnotationSession,
) -> Result<bool, String> {
    if !load_stored_preferences(&app)?.annotations.persist {
        return Ok(false);
    }
    write_annotation_session(&annotation_file(&app)?, &session)?;
    Ok(true)
}

#[tauri::command]
fn set_annotation_persistence(
    app: tauri::AppHandle,
    enabled: bool,
    session: Option<AnnotationSession>,
) -> Result<Preferences, String> {
    let mut preferences = load_stored_preferences(&app)?;
    let path = annotation_file(&app)?;
    if enabled {
        if let Some(session) = &session {
            write_annotation_session(&path, session)?;
        }
    } else if path.exists() {
        fs::remove_file(&path).map_err(|error| error.to_string())?;
    }
    preferences.annotations.persist = enabled;
    save_stored_preferences(&app, &preferences)?;
    Ok(preferences)
}

#[tauri::command]
fn set_capture_exclusion(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    let mut preferences = load_stored_preferences(&app)?;
    apply_capture_exclusion(&app, enabled)?;
    preferences.annotations.exclude_from_capture = enabled;
    save_stored_preferences(&app, &preferences)
}

#[tauri::command]
fn export_annotations(
    path: String,
    png_data_url: String,
    session: AnnotationSession,
) -> Result<ExportResult, String> {
    let (png_path, json_path) = export_annotations_to(Path::new(&path), &png_data_url, &session)?;
    Ok(ExportResult {
        png_path,
        json_path,
    })
}

fn main() {
    let shortcuts_available = global_shortcuts_available();
    let mut builder = tauri::Builder::default()
        .manage(OverlayState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build());
    if shortcuts_available {
        builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());
    }
    builder
        .setup(move |app| {
            #[cfg(target_os = "linux")]
            start_pen(app.handle());
            register_global_shortcuts(app.handle(), shortcuts_available);
            apply_stored_capture_exclusion(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == OVERLAY_LABEL {
                // Alt+F4 must not destroy the reusable overlay window.
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                    let _ = window.app_handle().emit("overlay-visibility", false);
                }
                return;
            }
            // The hidden overlay is still a window. Closing the notebook must
            // not leave a headless Folio process behind.
            // The webview can prevent a close while writing the current page.
            if matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![
            is_flatpak,
            #[cfg(target_os = "linux")]
            flatpak_update,
            notebook_index,
            markdown::export_markdown,
            save_page,
            load_page,
            load_preferences,
            set_default_folder,
            set_locale,
            watch_enabled,
            watch,
            show_overlay,
            hide_overlay,
            toggle_overlay,
            set_overlay_mode,
            overlay_info,
            load_annotation_session,
            save_annotation_session,
            set_annotation_persistence,
            set_capture_exclusion,
            export_annotations
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Folio");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("folio-app-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("scratch folder");
        dir
    }

    fn session() -> AnnotationSession {
        let mut session = AnnotationSession::new(1920.0, 1080.0);
        session.strokes.push(folio_core::Stroke::with_color(
            vec![folio_core::Point::new(10.0, 20.0, 0.5)],
            "#dc2626",
        ));
        session
    }

    #[test]
    fn interrupted_writes_do_not_block_future_saves() {
        let dir = scratch("pending");
        let path = dir.join(PAGE_FILE_NAME);
        replace_file(&path, b"original").unwrap();
        let pending = path.with_extension("folio-pending");
        fs::write(&pending, b"interrupted").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&path, fs::Permissions::from_mode(0o640)).unwrap();
        }
        replace_file(&path, b"replacement").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o640
            );
        }
        assert_eq!(fs::read(&pending).unwrap(), b"interrupted");
        assert_eq!(fs::read(&path).unwrap(), b"replacement");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn missing_preferences_mean_no_default() {
        let dir = scratch("missing");
        let preferences = read_preferences(&dir.join(SETTINGS_FILE_NAME)).expect("defaults");

        assert_eq!(preferences, Preferences::default());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn annotation_preferences_are_ephemeral_and_recordable_by_default() {
        let preferences = Preferences::default();

        assert!(!preferences.annotations.persist);
        assert!(!preferences.annotations.exclude_from_capture);
    }

    #[test]
    fn preferences_round_trip_with_camel_case() {
        let dir = scratch("round-trip");
        let path = dir.join(SETTINGS_FILE_NAME);
        let expected = Preferences {
            default_folder: Some("D:\\Notes\\Folio".to_owned()),
            locale: Some("fr".to_owned()),
            annotations: AnnotationPreferences {
                persist: true,
                exclude_from_capture: true,
            },
        };

        write_preferences(&path, &expected).expect("write");
        let json = fs::read_to_string(&path).expect("read json");

        assert!(json.contains("\"defaultFolder\""));
        assert!(json.contains("\"locale\": \"fr\""));
        assert!(json.contains("\"excludeFromCapture\""));
        assert_eq!(read_preferences(&path).expect("read"), expected);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn older_preferences_get_ephemeral_annotations() {
        let dir = scratch("older-preferences");
        let path = dir.join(SETTINGS_FILE_NAME);
        fs::write(&path, r#"{"defaultFolder":"D:\\Notes\\Folio"}"#).expect("seed");

        let preferences = read_preferences(&path).expect("read");

        assert_eq!(
            preferences.default_folder.as_deref(),
            Some("D:\\Notes\\Folio")
        );
        assert_eq!(preferences.locale, None);
        assert_eq!(preferences.annotations, AnnotationPreferences::default());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn settings_without_a_locale_keep_the_default_folder() {
        let dir = scratch("legacy-locale");
        let path = dir.join(SETTINGS_FILE_NAME);
        fs::write(&path, r#"{"defaultFolder":"D:\\Notes\\Folio"}"#).expect("seed legacy settings");

        let preferences = read_preferences(&path).expect("legacy settings");

        assert_eq!(
            preferences.default_folder.as_deref(),
            Some("D:\\Notes\\Folio")
        );
        assert_eq!(preferences.locale, None);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn only_supported_locales_are_written() {
        assert_eq!(validate_locale("en").as_deref(), Ok("en"));
        assert_eq!(validate_locale("fr").as_deref(), Ok("fr"));
        assert!(validate_locale("de").is_err());
    }

    #[test]
    fn a_default_folder_change_preserves_the_locale() {
        let dir = scratch("preserve-locale");
        let path = dir.join(SETTINGS_FILE_NAME);
        let mut preferences = Preferences {
            default_folder: Some("D:\\Notes".to_owned()),
            locale: Some("fr".to_owned()),
            annotations: AnnotationPreferences::default(),
        };
        write_preferences(&path, &preferences).expect("write");

        preferences.default_folder = Some("E:\\Carnets".to_owned());
        write_preferences(&path, &preferences).expect("update");

        assert_eq!(
            read_preferences(&path).expect("read").locale.as_deref(),
            Some("fr")
        );
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn malformed_preferences_are_never_overwritten() {
        let dir = scratch("malformed");
        let path = dir.join(SETTINGS_FILE_NAME);
        fs::write(&path, "{not json").expect("seed malformed settings");

        let result = write_preferences(&path, &Preferences::default());

        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&path).expect("still there"), "{not json");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn a_file_is_not_a_folder() {
        let dir = scratch("file");
        let file = dir.join("page.folio");
        fs::write(&file, "page").expect("seed file");

        assert!(validate_folder(Some(file.display().to_string())).is_err());
        assert_eq!(validate_folder(Some("  ".to_owned())), Ok(None));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn annotation_session_round_trips_in_a_folder() {
        let dir = scratch("annotations");
        let path = dir.join(ANNOTATION_FILE_NAME);
        let expected = session();

        write_annotation_session(&path, &expected).expect("write");
        let json = fs::read_to_string(&path).expect("read json");

        assert!(json.contains("folio.annotations/1"));
        assert_eq!(
            read_annotation_session(&path).expect("read"),
            Some(expected)
        );
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn malformed_annotation_session_is_never_overwritten() {
        let dir = scratch("malformed-annotations");
        let path = dir.join(ANNOTATION_FILE_NAME);
        fs::write(&path, "{not json").expect("seed malformed session");

        let result = write_annotation_session(&path, &session());

        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&path).expect("still there"), "{not json");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn export_writes_png_and_a_json_sidecar() {
        let dir = scratch("export");
        let path = dir.join("sketchnote.png");
        let png = "data:image/png;base64,iVBORw0KGgo=";

        let (png_path, json_path) = export_annotations_to(&path, png, &session()).expect("export");

        assert_eq!(png_path, path.display().to_string());
        assert_eq!(fs::read(&path).expect("png"), b"\x89PNG\r\n\x1a\n");
        let json = fs::read_to_string(&json_path).expect("json");
        assert!(json.contains("folio.annotations/1"));
        assert!(json.contains("\"width\": 1920.0"));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn export_refuses_a_malformed_sidecar() {
        let dir = scratch("export-malformed");
        let path = dir.join("sketchnote.png");
        let json_path = dir.join("sketchnote.json");
        fs::write(&json_path, "{not json").expect("seed malformed sidecar");

        let result = export_annotations_to(&path, "data:image/png;base64,iVBORw0KGgo=", &session());

        assert!(result.is_err());
        assert_eq!(
            fs::read_to_string(&json_path).expect("still there"),
            "{not json"
        );
        assert!(!path.exists(), "the PNG is not written before the refusal");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn export_requires_a_png_path_and_data_url() {
        let dir = scratch("export-input");
        let session = session();

        assert!(
            export_annotations_to(
                &dir.join("sketchnote.jpg"),
                "data:image/png;base64,iVBORw0KGgo=",
                &session
            )
            .is_err()
        );
        assert!(
            export_annotations_to(
                &dir.join("sketchnote.png"),
                "data:image/jpeg;base64,AA",
                &session
            )
            .is_err()
        );
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn shortcut_labels_use_ctrl_on_linux_and_windows() {
        assert_eq!(display_shortcut(SHOW_HIDE_SHORTCUT), "Ctrl+Shift+A");
        assert_eq!(display_shortcut(MODE_SHORTCUT), "Ctrl+Shift+D");
    }
}
