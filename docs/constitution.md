# Inkstone constitution

These rules are non-negotiable unless an ADR records the exception and the user approves it.

## Product

Inkstone is a handwriting notebook for Linux and Windows that turns pages into searchable Markdown
in the user's vault. The writing experience is the product; integrations are secondary.

## Local-first

- Notes are plain files in a folder the user owns.
- No account is required to write, read, search or export.
- No telemetry, no analytics, no remote model call without an explicit action.
- SQLite is an index, never the source of truth.

## Performance

- Pointer-to-paint p95 under 30 ms at 3840x2160, on the reference machine (Lenovo X1, Intel UHD).
- No more than 1% dropped frames during continuous writing.
- Pressure and tilt must reach the canvas on both operating systems.
- A performance regression blocks the change.

## Portability

- Core logic lives in Rust and stays independent of the desktop shell.
- Every feature is verified on Linux and Windows before merge.
- Export must work without Inkstone: PDF, PNG, SVG and Markdown with page images.

## Data and formats

- Document format is versioned and documented.
- Unreadable files are never overwritten.
- Imports and exports round-trip without silent data loss.

## Licences

- Prefer MIT, Apache-2.0, BSD and ISC.
- GPL/AGPL code is allowed only when the whole distributed app remains GPL-compatible.
- tldraw requires a commercial licence decision before production use.
