use std::io::{self, Write};
use std::path::Path;
use tauri_plugin_dialog::DialogExt;

fn write_copy(path: &Path, text: &str) -> io::Result<()> {
    let parent = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    let mut pending = tempfile::NamedTempFile::new_in(parent)?;
    pending.write_all(text.as_bytes())?;
    pending.as_file().sync_all()?;
    pending.persist_noclobber(path).map_err(|e| e.error)?;
    Ok(())
}

#[tauri::command]
pub async fn export_markdown(
    window: tauri::Window,
    text: String,
    quarto: bool,
) -> Result<bool, String> {
    if window.label() != "main" {
        return Err("Invalid window".into());
    }
    let ext = if quarto { "qmd" } else { "md" };
    let Some(file) = window
        .dialog()
        .file()
        .add_filter("Markdown", &[ext])
        .set_file_name(format!("Note-copy.{ext}"))
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let mut path = file.into_path().map_err(|e| e.to_string())?;
    if path.extension().is_none() {
        path.set_extension(ext);
    }
    if !path
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case(ext))
    {
        return Err("Unexpected file extension".into());
    }
    write_copy(&path, &text).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_bytes_and_refuses_existing_destinations() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Été.qmd");
        let text = "\u{feff}Été\r\n";
        write_copy(&path, text).unwrap();
        assert_eq!(
            write_copy(&path, "other").unwrap_err().kind(),
            io::ErrorKind::AlreadyExists
        );
        assert_eq!(std::fs::read(path).unwrap(), text.as_bytes());
        assert_eq!(dir.path().read_dir().unwrap().count(), 1);
    }
}
