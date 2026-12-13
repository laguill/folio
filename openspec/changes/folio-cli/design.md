# Design

## Context

`folio-core` owns the page model and the gzip envelope; `docs/format.md` is the contract. The desktop
app is the only consumer today, and it needs GTK and a window. The owner wants the format verifiable
by an agent in this container, where no window exists and the only proof is a command and its output.

## Goals / Non-Goals

**Goals:** a deterministic SVG of any page, a statistics report an agent can assert on, four small
commands, and a CI step that proves the round trip. The core stays pure and UI-agnostic.

**Non-Goals:** the final export (pressure-varying outlines, PDF, PNG), a replacement for the live
canvas, a plugin or a service, and any change to the page format.

## Decisions

### Renderer and statistics live in the core

`render_svg` and `stats` take `&Page` and return owned data. No disk, no clock, no Tauri, so the
desktop app, the CLI and a future export can share them, and a test needs no fixture file. The CLI
owns arguments and file I/O only.

Alternative rejected: rendering inside `folio-cli`. It would put the page math outside the crate that
owns the page model, and the app could not reuse it.

### Fixed two-decimal output, normalized negative zero

Every number in the SVG is formatted with `{:.2}`, and `-0.0` prints as `0.00`. `f32` formatting is
stable in Rust, so the same page yields byte-identical SVG and a test can compare strings without a
snapshot file. Coordinates are not rounded in the model; only the view is.

Alternative rejected: shortest round-trip formatting. It is exact but makes a diff noisy and the output
unreadable for a human checking a stroke.

### One width per stroke, from mean pressure

`stroke-width = 1.00 + 5.00 * mean_pressure`, constant along the stroke. A pressure-varying outline
needs a filled polygon per stroke, segment normals and join handling: that is a real export feature,
not a debug view. The limitation is documented on the function rather than hidden.

Alternative rejected: one `<path>` per point with its own width. It fakes variation with visible steps
and multiplies the output size.

### Effective cadence, not a target rate

`points_per_second = points / (last time - first time)`. A page with a single timestamp reports `0`,
because no interval exists; reporting `inf` or the sample count would mislead. The numbers describe
what the file recorded, which is exactly what an agent needs to compare two runs.

### Arguments parsed by hand

Four commands and three options do not justify `clap`: it would add a proc-macro build to a tool that
runs on every check, and the lockfile already carries enough. `parse_args` handles `--json` and
`--out` and refuses an unknown flag instead of ignoring it.

### `synth` is deterministic

Fixed coordinates, pressures and timestamps, no randomness and no clock. The same command writes the
same bytes on every run, so CI and a human can compare files and the round-trip test can assert exact
counts.

## Risks / Trade-offs

- **Debug view, not export.** The SVG does not show pressure variation along a stroke and may never
  match the canvas anti-aliasing. It proves geometry and ordering, not the writing feel.
- **Second renderer later.** The real export will need an outline renderer. The pure function keeps
  the door open: a new function can live beside `render_svg` without touching the CLI contract.
- **No local compiler in the agent container by default.** The gates run through the prepared linker
  shim in `/tmp/opencode`; CI stays the authority for both operating systems.
