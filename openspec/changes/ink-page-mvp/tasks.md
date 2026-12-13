# Tasks

Every task names the command that proves it. Run commands from the repository root. The agent container
has no GTK or WebKitGTK, so the desktop build happens in CI; the core gates run locally.

## 1. Core page format (F2.2, F3.1)

- [x] 1.1 Align the workspace licence with the repository: `Apache-2.0`, no crate override.
  - Verify: `grep -q '^license = "Apache-2.0"' Cargo.toml && ! grep -rq "MIT OR Apache-2.0" Cargo.toml crates/*/Cargo.toml`
- [x] 1.2 Add `Point`, `Stroke` and `Page` with tilt, integer microseconds, `format`, `version` and a
  header-first JSON reader that refuses an unknown format, an unknown version and a malformed payload.
  - Verify: `cargo nextest run -p folio-core`
- [x] 1.3 Wrap the JSON payload in a gzip envelope: `Page::to_bytes` and `Page::from_bytes`, refusing a
  file that is not valid gzip or whose JSON is unreadable. Keep `to_json` and `from_json` for the
  payload.
  - Verify: `cargo nextest run -p folio-core` (the envelope tests pass)
- [x] 1.4 Enforce non-decreasing `time_us` across the whole page, including at the boundary between two
  strokes.
  - Verify: `cargo nextest run -p folio-core` (`decreasing_timestamps_across_strokes_are_refused` passes)
- [x] 1.5 Document the gzip envelope, the JSON payload, a complete example, how to inspect the file and
  the evolution rules.
  - Verify: `grep -q 'gunzip -c page.folio' docs/format.md && grep -q 'Evolution rules' docs/format.md`

## 2. Desktop page (F2.1, F3.1)

The desktop tasks land with the stacked app PR on `change/ink-page-app`. This change validates
completely only once that PR and this one are both merged.

## 3. Tests and gates

- [x] 3.1 Cover the round trip without loss, a two-stroke page with its order preserved, a blank page,
  unknown fields ignored on read, an unknown version, a malformed payload, a non-gzip file and a
  decreasing timestamp across strokes.
  - Verify: `cargo nextest run -p folio-core` (the named tests pass)
- [x] 3.2 Rust gates: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo nextest run --workspace`, `cargo deny check`.
  - Verify: the four commands above, in that order
