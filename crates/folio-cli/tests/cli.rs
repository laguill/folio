//! End-to-end check of the four commands through the built binary.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

const BIN: &str = env!("CARGO_BIN_EXE_folio-cli");

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("folio-cli-{}-{name}", std::process::id()));
    fs::create_dir_all(&dir).expect("create scratch dir");
    dir
}

fn run(args: &[&str]) -> Output {
    Command::new(BIN)
        .args(args)
        .output()
        .expect("run folio-cli")
}

fn utf8(path: &Path) -> &str {
    path.to_str().expect("utf-8 path")
}

#[test]
fn synth_inspect_render_round_trip() {
    let dir = scratch("round-trip");
    let folio = dir.join("page.folio");
    let svg = dir.join("page.svg");

    let output = run(&["synth", "--out", utf8(&folio)]);
    assert!(output.status.success(), "synth failed");
    assert!(folio.exists());

    let output = run(&["inspect", utf8(&folio)]);
    assert!(output.status.success(), "inspect failed");
    let text = String::from_utf8_lossy(&output.stdout);
    assert!(text.contains("strokes  2"), "{text}");
    assert!(text.contains("points   7"), "{text}");

    let output = run(&["inspect", utf8(&folio), "--json"]);
    assert!(output.status.success(), "inspect --json failed");
    let json = String::from_utf8_lossy(&output.stdout);
    assert!(json.contains("\"strokes\": 2"), "{json}");
    assert!(json.contains("\"points\": 7"), "{json}");

    let output = run(&["render", utf8(&folio), "--out", utf8(&svg)]);
    assert!(output.status.success(), "render failed");
    let rendered = fs::read_to_string(&svg).expect("read svg");
    assert_eq!(rendered.matches("<path").count(), 2);

    assert!(run(&["validate", utf8(&folio)]).status.success());

    fs::remove_dir_all(&dir).ok();
}

#[test]
fn validate_refuses_a_file_that_is_not_a_page() {
    let dir = scratch("invalid");
    let path = dir.join("not-a-page.folio");
    fs::write(&path, b"plain text").expect("write fixture");

    let output = run(&["validate", utf8(&path)]);

    assert!(!output.status.success(), "invalid file must fail");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("gzip"), "{stderr}");

    fs::remove_dir_all(&dir).ok();
}
