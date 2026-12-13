# Design

## Context

The owner fixed the v1 scope: one page, stylus ink, save, reopen. The shell is Tauri 2 (ADR 0002) and
`folio-core` is UI-agnostic. The page must stay readable without Folio, and an unreadable file must
never be overwritten (constitution). The roadmap splits this work across F2.1, F2.2 and F3.1; this
change lands the smallest slice that closes the v1 loop.

## Goals / Non-Goals

**Goals:** one page in the desktop app; pressure and tilt captured per point; save and reopen through
the core with no loss; a documented, versioned gzip envelope around a JSON document; CI proof that the
app compiles on Linux and Windows.

**Non-Goals:** OCR, multiple pages, navigation, sync, accounts, export, packaging, file picker, atomic
write, crash recovery, index, latency measurement.

## Decisions

### Gzip envelope, JSON payload

A `.folio` file is a gzip stream whose payload is the same `folio.page/1` JSON document. `to_bytes` and
`from_bytes` own the envelope; `to_json` and `from_json` stay public as the payload layer, so a bug
report can compare the decompressed JSON without a Folio build.

The envelope follows Rnote, Xournal++ and VectorCraft: one compressed file that `gunzip -c` still
renders as readable JSON. It also leaves the multi-page question open: a later document can keep the
same envelope and change the JSON root with a new `format` and `version`, instead of inventing a second
container.

Alternative rejected: raw JSON with the `.folio` extension. It is simpler to inspect, but pages grow
several times larger on disk and the extension would stop signalling a distinct document type.

### Header-first version check

`Page::from_bytes` decompresses the payload, then `Page::from_json` parses only `{ format, version }`
first, refuses an unknown pair, then parses the body. A future file whose body no longer matches
version 1 is reported as an unsupported version, not as a parse error. A file that is not a valid gzip
stream is refused before any JSON is read.

Alternative rejected: parse `Page` and check the version afterwards. A version 2 file with a changed
body would fail deserialization before the version is readable, and the user would see a misleading
"malformed file" message.

### Coordinates, pressure, tilt and time

Coordinates are `f32` CSS pixels at 100% zoom, origin at the top-left. Pressure is `f32` in `[0, 1]`.
Tilt is two `f32` degrees. Time is `i64` microseconds and must be non-decreasing across the whole page,
including at the boundary between two strokes, so a reload can never reorder samples. `serde_json`
writes the shortest form that round-trips an `f32`, so save then load is exact; a test asserts equality
on the whole `Page`.

Alternative rejected: `f64` coordinates. Pointer samples and canvas pixels are `f32` on both platforms;
widening at the boundary would add precision the device never reported.

### The live stroke stays out of React

`apps/desktop/src/paper.ts` is an imperative class that owns the canvas, the point buffer of the stroke
in progress and all painting. React owns the toolbar and the status line only. On pen-up the class keeps
the committed stroke; saving reads the page from the class through a ref.

Alternative rejected: a `useState` point list. Every pointer sample would re-render React, adding work
between the sample and the paint, against the latency budget.

### The Tauri crate outside the root workspace

`apps/desktop/src-tauri` has its own `[workspace]` and is excluded from the root one. Tauri links
WebKitGTK and GTK on Linux, which the heavyweight Rust job should not install to lint the core. CI adds
a desktop matrix that installs the libraries, builds the frontend, then runs fmt, clippy and build on
the app.

Trade-off: the app has its own dependency graph and lockfile, and the root `cargo` commands do not see
it. The CI desktop job is the gate that covers it.

### One document file, two commands

`save_page` and `load_page` take no path: they act on one page file in the OS app-data directory and
return that path for display. A native picker, a chosen folder and safe writes belong to F3.2, which will
add the path as a command argument. `save_page` parses an existing file before writing over it and
refuses when that file is unreadable.

Alternative rejected: adding the Tauri dialog plugin now. It adds a dependency, a capability and a
picker flow that F3.2 would replace, for no gain on the v1 loop.

### Canvas geometry

The canvas paints at `devicePixelRatio` and the model stores CSS pixels, so a saved point maps to the
same screen position at 100% zoom on another window size. Trimming a stroke to a moving window, dirty
rectangles and the instrumented frame log stay with F1.2 and F2.3.

## Risks / Trade-offs

- **Unverified in this container.** The agent host has no GTK or WebKitGTK, so the desktop app cannot
  be compiled here. The core gates run locally; CI is the authority for the desktop build, and the PR
  states which gates ran where.
- **No latency number.** This page is not the F1.2 instrumented page and no filmed run was made. The
  latency budgets stay unmeasured for this change, as the roadmap expects until F1.2.
- **Plain write.** A crash during `save_page` can leave a truncated file. F3.2 owns the atomic write and
  recovery; the guard only prevents overwriting a file that does not parse.
- **Fixed location.** The owner cannot choose where the page lives until F3.2. The file is still one
  document they can copy, and `gunzip -c` opens it without Folio.
