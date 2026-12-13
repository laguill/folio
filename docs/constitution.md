# Folio constitution

These rules are non-negotiable unless an ADR records the exception and the user approves it.

## Product

Folio is a handwriting notebook for Linux and Windows that turns pages into searchable Markdown
in the user's vault. The writing experience is the product; integrations are secondary.

## Local-first

- Notes are plain files in a folder the user owns.
- No account is required to write, read, search or export.
- No telemetry, no analytics, no remote model call without an explicit action.
- SQLite is an index, never the source of truth.

## Performance

- Pointer-to-paint means perceived: the pointer sample to the pixels displayed on screen.
- Perceived pointer-to-paint p95 at or under 40 ms at 3840x2160, on the reference machine (Lenovo X1,
  Intel UHD). This is the product budget.
- Draw p95 strictly under 30 ms on the same run: the sample to the frame submitted to the compositor.
  This is the internal budget.
- Both budgets are mandatory. A run that misses either one fails, whatever the other says.
- No more than 1% dropped frames during continuous writing.
- Pressure and tilt must reach the canvas on both operating systems.
- A performance regression blocks the change.

`docs/adr/0003-latency-budgets.md` defines perceived, the measurement and the consequence of missing a
budget. `docs/perf.md` defines how the numbers are produced.

## Portability

- Core logic lives in Rust and stays independent of the desktop shell.
- Every feature is verified on Linux and Windows before merge.
- Export must work without Folio: PDF, PNG, SVG and Markdown with page images.

## Data and formats

- Document format is versioned and documented.
- Unreadable files are never overwritten.
- Imports and exports round-trip without silent data loss.

## Licences

- Prefer MIT, Apache-2.0, BSD and ISC.
- GPL/AGPL code is allowed only when the whole distributed app remains GPL-compatible.
- tldraw requires a commercial licence decision before production use.
