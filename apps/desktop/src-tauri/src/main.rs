#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use folio_core::Page;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[cfg(target_os = "linux")]
use tauri::Emitter;

const PAGE_FILE_NAME: &str = "page.folio";
const SETTINGS_FILE_NAME: &str = "settings.json";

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

/// Machine-local preferences. The page never carries its own destination.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Preferences {
    #[serde(default)]
    default_folder: Option<String>,
    #[serde(default)]
    locale: Option<String>,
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
fn save_page(app: tauri::AppHandle, page: Page, folder: Option<String>) -> Result<String, String> {
    let path = page_file(&app, folder)?;
    if path.exists() {
        let existing = fs::read(&path).map_err(|error| error.to_string())?;
        if let Err(error) = Page::from_bytes(&existing) {
            return Err(format!("refusing to overwrite an unreadable page: {error}"));
        }
    }
    let bytes = page.to_bytes().map_err(|error| error.to_string())?;
    fs::write(&path, bytes).map_err(|error| error.to_string())?;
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|_app| {
            #[cfg(target_os = "linux")]
            start_pen(_app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            save_page,
            load_page,
            load_preferences,
            set_default_folder,
            set_locale,
            watch_enabled,
            watch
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

    #[test]
    fn missing_preferences_mean_no_default() {
        let dir = scratch("missing");
        let preferences = read_preferences(&dir.join(SETTINGS_FILE_NAME)).expect("defaults");

        assert_eq!(preferences, Preferences::default());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn preferences_round_trip_with_camel_case() {
        let dir = scratch("round-trip");
        let path = dir.join(SETTINGS_FILE_NAME);
        let expected = Preferences {
            default_folder: Some("D:\\Notes\\Folio".to_owned()),
            locale: Some("fr".to_owned()),
        };

        write_preferences(&path, &expected).expect("write");
        let json = fs::read_to_string(&path).expect("read json");

        assert!(json.contains("\"defaultFolder\""));
        assert!(json.contains("\"locale\": \"fr\""));
        assert_eq!(read_preferences(&path).expect("read"), expected);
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
}
