# Proposal

## Why

An agent cannot see a stroke or measure a cadence today: the app needs a window, and the format can
only be checked by hand with `gunzip -c`. `crates/folio-cli` is a stub that prints one set of bounds.
Nothing verifies that a page renders, that a saved file parses, or that the samples arrive at a usable
rate, so a regression in the format or in the sample flow stays invisible until a human opens the app.

## What Changes

- Add two pure functions to `folio-core`, with no filesystem access: `render_svg(&Page) -> String`
  produces a deterministic SVG with a `viewBox` at the page size and one `<path>` per non-empty
  stroke, and `stats(&Page) -> Stats` measures counts, duration, effective cadence, pressure spread and
  tilt bounds.
- Turn `folio-cli` into the verification tool: `inspect` (text or `--json`), `render --out`,
  `validate` (exit code), and `synth --out` (a deterministic two-stroke page).
- Cover the SVG prefix and `viewBox`, the statistics of a known page, and a `synth` then `inspect`
  then `render` round trip through the built binary.
- Add a CI step that runs the three commands and checks the SVG exists and contains `<path>`.
- Document the four commands and one sample output in `crates/folio-cli/README.md`.

## Capabilities

### New Capabilities

- `folio-cli`: the pure renderer and statistics in the core, and the four commands that make a page
  observable without a window.

### Modified Capabilities

None. The page format and the desktop app are unchanged.

## Impact

- `crates/folio-core` (new `render` module), `crates/folio-cli` (binary, tests, README),
  `.github/workflows/ci.yml`, `openspec/changes/folio-cli`.
- `serde_json` is already in the workspace for the core; the CLI reuses it for `--json` and adds no
  dependency to the lockfile.
- Out of scope: pressure-varying stroke outlines, PDF and PNG export, opening a page in the desktop
  app from the CLI, and any rewrite of a page file. Rendering the live canvas and the final export
  belong to later changes.
