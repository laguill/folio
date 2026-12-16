# Proposal

## Why

Two hand-written mechanisms are weaker than the libraries the owner pointed at.

- The notebook binds shortcuts with a raw `keydown` listener: it matches on `event.key` only, so it
  ignores AZERTY and non-Latin layouts, fires inside text fields, and has no notion of scopes or of
  an open overlay.
- The page's undo and erase rules are checked by three example tests. A sequence of gestures that
  exposes a wrong undo step, or a probe that sits between two sampled points, is not covered.

The owner asked for TanStack Hotkeys 1.0 and the TanStack Oracles framework, both as a whole.

## What Changes

- `@tanstack/react-hotkeys` replaces the raw listener: `useHotkeys` with `Mod+S`, `Mod+O`, `Mod+Z`,
  `Escape`, `F`, `P` and `E`, layout-aware and ignoring focused controls by default.
- `@tanstack/oracles` with `fast-check` adds two oracle properties over the page state machine:
  - `page-undo` checks that undo restores the exact stroke list that preceded the last effective
    gesture, across eleven histories including the undo limit, with a calibration that must reject a
    stroke list that kept the undone stroke.
  - `eraser-geometry` checks that a stroke is erased exactly when the tip comes within the eraser
    radius of the drawn line, with a model that walks the polyline at 0.25 px instead of projecting
    onto segments.
- The page's gesture logic moves to `src/page-ops.ts`, so both the canvas and the oracle drive the
  same pure functions.

## Capabilities

### New Capabilities

- `hotkeys`: layout-aware shortcuts bound through one declaration.
- `page-oracle`: executable laws for undo and erasing, with models and calibrations.

### Modified Capabilities

None. The page format, the Rust core and the shell are unchanged.

## Impact

- `apps/desktop/src/App.tsx`, new `src/page-ops.ts`, `src/paper.ts`, `src/oracles/`, `package.json`,
  `pnpm-workspace.yaml` and the lockfile.
- The two packages are days old, so pnpm's `minimumReleaseAge` delay is bypassed for them by name;
  the exclusion is visible in `pnpm-workspace.yaml` rather than hidden.

## Not done

TanStack Hotkeys works inside the page. The global shortcut that opens the annotation overlay over
another application is an operating-system concern and still goes through X11 grabs, which Wayland
key presses never reach. That fix needs the XDG GlobalShortcuts portal and is a separate change.
