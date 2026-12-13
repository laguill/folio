# Proposal

## Why

The v1 promise is one page: write on it with the stylus, save it to a plain file, reopen it identical.
Today `folio-core` holds points and bounds but no page, no format and no version, and the frontend is a
walking skeleton with no canvas. Nothing can be saved, so nothing can be reopened: the first product
promise is unimplemented.

## What Changes

- Fix `workspace.package.license` to `Apache-2.0`, matching LICENSE since the licence change; no crate
  overrides the value.
- Add `Point`, `Stroke` and `Page` to `folio-core`: tilt and integer-microsecond timestamps per point,
  JSON serialization carrying `format = folio.page/1` and an integer `version`, and explicit refusal of
  an unknown version, an unknown format or a malformed payload. The core stays free of Tauri, React and
  filesystem access.
- Wrap the JSON payload in a gzip envelope: `Page::to_bytes` and `Page::from_bytes` produce and read a
  single `.folio` file, and refuse a file that is not valid gzip or whose JSON is unreadable.
- Document the envelope and the payload in `docs/format.md`, with a complete example, how to inspect a
  file and the evolution rules.
- Add a Tauri 2 app in `apps/desktop`: one blank page, a stylus stroke carrying pressure and tilt, and
  two commands, `save_page` and `load_page`, that call the core. The live stroke stays outside React
  state.
- Add a CI job that builds the app on Ubuntu and Windows, with the Linux system libraries.
- Cover the round trip, a two-stroke order, a blank page, ignored unknown fields, an unknown version, a
  malformed payload, a non-gzip file and a decreasing timestamp across strokes with tests.

## Capabilities

### New Capabilities

- `page-format`: the versioned, documented page file, its reader rules and lossless round trip.
- `ink-page`: the single-page desktop app, stylus input and persistence through the core.

### Modified Capabilities

None.

## Impact

- `Cargo.toml`, `crates/folio-core`, `docs/format.md`, `apps/desktop`, `.github/workflows/ci.yml`.
- The change lands in two stacked PRs: the core format and its tasks in the first, the desktop app and
  its tasks in the second. The OpenSpec change validates completely only when both are merged.
- `apps/desktop/src-tauri` is excluded from the root Cargo workspace so the Rust gate does not require
  WebKitGTK and GTK; CI builds and lints it in a dedicated job.
- Out of scope: OCR, multiple pages, sync, accounts, file picker, atomic write and crash recovery,
  export, packaging.
