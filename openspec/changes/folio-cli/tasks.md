# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Core: pure renderer and statistics

- [x] 1.1 Add `render_svg(&Page) -> String`: `viewBox` at the page size, one `<path>` per non-empty
  stroke, `fill="none"`, width from mean pressure, fixed two-decimal output, and the constant-width
  limitation documented.
  - Verify: `cargo nextest run -p folio-core render::tests::svg_of_a_known_stroke_is_deterministic`
- [x] 1.2 Add `stats(&Page) -> Stats`: counts, duration, effective cadence, pressure min, max, mean and
  distinct count, tilt bounds per axis, page bounds.
  - Verify: `cargo nextest run -p folio-core render::tests::stats_measure_a_known_page`
- [x] 1.3 Keep the core free of disk, clock and randomness: the module imports `Page` and `serde` only.
  - Verify: `! grep -q 'std::fs' crates/folio-core/src/render.rs`

## 2. CLI commands

- [x] 2.1 `inspect <file> [--json]` prints the statistics in text, or the same object as JSON.
  - Verify: `cargo nextest run -p folio-cli cli::synth_inspect_render_round_trip` (text and JSON lines)
- [x] 2.2 `render <file> --out <svg>` writes the SVG and reports the path.
  - Verify: `cargo nextest run -p folio-cli cli::synth_inspect_render_round_trip` (2 `<path>`)
- [x] 2.3 `validate <file>` exits `0` on a readable page and non-zero with a clear reason otherwise.
  - Verify: `cargo nextest run -p folio-cli cli::validate_refuses_a_file_that_is_not_a_page`
- [x] 2.4 `synth --out <file>` writes a fixed two-stroke page, byte-identical on every run.
  - Verify: `cargo run -q -p folio-cli -- synth --out /tmp/page.folio && gzip -t /tmp/page.folio`
- [x] 2.5 Parse arguments by hand; `clap` is not added, and `serde_json` is reused from the workspace.
  - Verify: `! grep -q '^clap' crates/folio-cli/Cargo.toml && cargo tree -p folio-cli | grep -q serde_json`

## 3. Tests and CI

- [x] 3.1 Assert the `d` prefix and the `viewBox` of a known stroke, and inspect the known page's
  statistics.
  - Verify: `cargo nextest run -p folio-core`
- [x] 3.2 Round trip `synth` then `inspect` then `render` through the built binary.
  - Verify: `cargo nextest run -p folio-cli`
- [x] 3.3 CI runs `synth`, `inspect`, `render`, then checks the SVG exists and contains `<path>`.
  - Verify: `grep -q 'grep -q' .github/workflows/ci.yml && grep -q "page.svg" .github/workflows/ci.yml`
- [x] 3.4 Document the four commands and one sample output.
  - Verify: `grep -q 'synth --out' crates/folio-cli/README.md && grep -q 'points/s' crates/folio-cli/README.md`

## 4. Gates and delivery

- [x] 4.1 Rust gates: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo nextest run --workspace`, `cargo deny check`.
  - Verify: the four commands above, in that order
- [x] 4.2 Web gates unchanged by this change but still mandatory:
  `pnpm lint`, `pnpm test`, `pnpm build`.
  - Verify: the three commands above
- [x] 4.3 OpenSpec change is valid.
  - Verify: `openspec validate folio-cli --strict`
- [ ] 4.4 Open one PR from `change/folio-cli` to `main`, without merging.
  - Verify: `gh pr view --json state,headRefName,baseRefName` shows `OPEN`, `change/folio-cli`, `main`
