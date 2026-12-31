# Velka constitution

These rules are non-negotiable unless an ADR records the exception and the user approves it.

## Product

Velka is a handwriting notebook for Linux and Windows that turns pages into searchable Markdown
in the user's vault. The writing experience takes priority over integrations.

The long-term goal is a local knowledge workspace where users can connect notes,
edit handwriting and publish computations. [ADR 0006](adr/0006-document-architecture.md)
defines the file boundaries. The [roadmap](roadmap.md) separates future capabilities
from the initial writing loop.

## Local-first

- Notes are plain files in a folder the user owns.
- No account is required to write, read, search or export.
- No telemetry, no analytics, no remote model call without an explicit action.
- SQLite is an index, never the source of truth.

## Performance

- The product gate is the owner's verdict on writing feel: on the reference machine, the stroke follows
  the pen tip.
- App-side latency is the engineering gate: from the `PointerEvent.timeStamp` to the animation frame that
  presents the ink, p95 at or under 30 ms at 3840x2160 on the reference machine (Lenovo X1, Intel UHD). A
  regression blocks the change.
- App-side latency excludes the input ingress, the compositor and the panel, so it is never quoted as the
  latency a user feels.
- Perceived pointer-to-paint at or under 40 ms is the stated product promise. It is not measured while no
  camera is available, and no run claims it as verified.
- Dropped frames are not measured today; the 1% guard returns with a camera or a frame counter.
- Pressure, tilt and positions must reach the canvas on both operating systems.

`docs/adr/0004-app-side-latency-gate.md` defines the three numbers, what app-side latency excludes and the
consequence of missing the gate. `docs/perf.md` defines how the numbers are produced.

## Portability

- Core logic lives in Rust and stays independent of the desktop shell.
- Every feature is verified on Linux and Windows before merge.
- Export must work without Velka: PDF, PNG, SVG and Markdown with page images.

## Data and formats

- Document format is versioned and documented.
- Unreadable files are never overwritten.
- Imports and exports round-trip without silent data loss.
- Existing vaults must remain usable without mandatory migration. Preserve source
  outside the edit, including unfamiliar syntax and reviewed OCR text.
- Opening or indexing a document must never execute its contents.

## Licences

- Prefer MIT, Apache-2.0, BSD and ISC.
- GPL/AGPL code is allowed only when the whole distributed app remains GPL-compatible.
- tldraw requires a commercial licence decision before production use.
