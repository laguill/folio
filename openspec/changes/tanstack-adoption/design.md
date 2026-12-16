# Design

## Context

The canvas holds `Page`, a live stroke and an undo stack. The undo stack and the eraser were written
inline in `Paper`, so nothing could exercise them without a canvas. The shortcut listener was a
`keydown` handler in `App`, matching `event.key` after a manual modifier check.

## Goals / Non-Goals

**Goals:** one declaration for the shortcuts, executable laws for undo and erasing, and a page module
that both the canvas and the oracle drive.

**Non-Goals:** a global shortcut over other applications, a cheat sheet UI, shortcut rebinding, a
generated (random) history source, and the mutation report.

## Decisions

### Gestures become data

`PageState = { strokes, past }` and `applyGesture(state, gesture)` are pure. `Paper` keeps one
`PageState` and replaces it on each gesture. A gesture that changes nothing returns the same object,
so "no undo step for an ineffective gesture" is a fact about identity, not a convention.

### The model restates the rule

The `page-undo` model keeps plain arrays of stroke identifiers and never imports production. The
eraser model samples the polyline at 0.25 px and keeps the closest distance, where production
projects onto each segment: two algorithms, one law.

### Borderline cases are excluded on purpose

The eraser oracle drops any case within 2 px of the radius. A property that fails on a rounding
difference teaches nothing and gets deleted within a week; `limits` names the exclusion.

### Histories are enumerated for now

Eleven readable histories, including sixty draws then sixty undos to reach the undo limit. A
generated `fast-check` source is the next step, once the laws have survived a few changes; the
framework is installed either way and the file is the place it grows.

## Risks

- The eraser model and production can agree while both are wrong about the compositor-to-page scale.
  The law is about page coordinates, which is what the oracle states.
- A new dependency released days ago: the lockfile pins the exact versions, and pnpm's release-age
  guard is bypassed for these two names only.
