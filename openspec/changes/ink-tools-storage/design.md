# Design

## Context

The current desktop page has one `Stroke { points }` shape and a fixed save path. Colour and shape
cleanup change how a stroke renders, and storage preferences belong to the shell, not to the page
format. The implementation must preserve existing pages and the writing latency path.

## Goals / Non-Goals

**Goals:** colour selection that survives save and reopen; optional shape cleanup with a manual
override; one-click session and default folder selection; default persistence across launches.

**Non-Goals:** multi-page documents, layers, text, selection or move of existing shapes, pressure
editing, cloud storage, and automatic migration of the old fixed page to a new folder.

## Decisions

### Page format version 2 carries colour

The v2 page keeps the v1 envelope and body, with one additive rendering field on each stroke:
`color`, a `#RRGGBB` string. A missing colour in a v1 file reads as the existing `#1b1725` ink.
`Page::from_bytes` validates the `(format, version)` pair first, accepts `folio.page/1` and
`folio.page/2`, and writes only `folio.page/2`. Unknown pairs are still refused before body parsing.
The new field changes rendering, so the version and format move together as `docs/format.md`
requires. A shape is not a new stored primitive: it is a normal coloured stroke whose points describe
the cleaned geometry, which keeps export, inspection and hit-testing unchanged.

Alternative rejected: store colour as an unvalidated arbitrary CSS string. It would make SVG output
and cross-platform rendering unsafe. The core accepts only six-digit hexadecimal colours.

### Recognition runs once, on pen-up

`shapes.ts` is pure TypeScript and receives the just-finished points. It returns a shape kind and a
new point list, or `null` when the gesture should stay freehand. `Paper` calls it only when shape
mode is active, before committing the stroke. Pointer move handling is untouched, preserving the
live ink path.

The automatic recogniser uses bounds, path length, endpoint closure and Ramer-Douglas-Peucker
simplification:

- a closed three-corner gesture becomes a triangle;
- a closed four-corner gesture becomes a rectangle, or a square when its aspect ratio is near one;
- a closed smoother gesture becomes an ellipse, or a circle when its aspect ratio is near one;
- an open straight gesture becomes a line;
- an open gesture with an arrowhead-like backtrack becomes an arrow, and the explicit arrow tool
  always adds a head at the endpoint.

An explicit rectangle, square, ellipse, circle, triangle, line or arrow uses the same geometry
builders with the requested kind. Small gestures and unrecognised open scribbles stay freehand.
The shape selector has `Automatique` plus the explicit kinds, so a recognition miss never blocks the
user. Generated points reuse the stroke colour, mean pressure and a monotonic timestamp range.

Alternative rejected: a machine-learning recogniser or a dependency. The needed geometric shapes are
small, deterministic and testable, and the app has no network or model requirement.

### React owns the toolbar, Paper owns the tool state

React renders the colour buttons, native colour input, shape toggle and shape selector. `Paper`
exposes small setters and copies the chosen colour and mode into its own fields, so no pointer sample
enters React state. Saving reads the same page snapshot as before. `App` owns the status line and
folder labels only.

### Session folder and default folder are different

The toolbar has `Dossier…` for the current session and `Dossier par défaut…` for a persisted choice.
At startup the frontend loads the default and uses it as the session folder. Choosing a session
folder does not silently change the default. Choosing a default updates both. There is no implicit
"remember wherever I last saved" behaviour.

`folio.ts` calls the native dialog exposed by `tauri-plugin-dialog`. The Rust commands receive the
session folder as an optional argument. Resolution order is:

1. the session folder passed by the frontend;
2. the persisted default folder;
3. the existing app-data directory.

The shell stores `{ "defaultFolder": "..." }` in `settings.json` under Tauri's app config directory.
A missing settings file means no default. Malformed settings are reported and are never silently
overwritten. The page remains `page.folio` inside the selected folder, and save/open both return or
use that path. The old fixed page is not moved automatically.

Alternative rejected: putting the folder in the page file or in `localStorage`. The folder is a
machine-local preference, not document content, and a WebView storage reset must not lose it.

## Risks / Trade-offs

- Axis-aligned cleanup does not preserve a rotated rectangle or triangle in automatic mode. The
  explicit tool also uses bounds in this change; rotated geometry is later work.
- Shape recognition can misclassify an unusual gesture. The mode is optional, the original stroke
  remains when no shape passes the thresholds, and the explicit selector provides a deterministic
  path.
- The old app-data `page.folio` is left in place. A user who chooses a new folder starts with a
  blank page there; copying the old file remains a manual operation.
- The dialog plugin is a new desktop-only dependency. Its licence and dependency tree must pass
  `cargo deny`, and both desktop CI targets must compile it. The agent container cannot run that
  build because WebKitGTK/GTK is unavailable.