# Proposal

## Why

Paper-only focus mode left the page in the wrong grid cell, so it stayed small and could not
refill the window. The eraser also removed whole strokes and needed a palette click, which made
correcting part of a line slow with a stylus.

## What Changes

- Paper-only mode gives the workspace and sheet the full viewport, so the page resizes and
  recentres immediately when the bars are hidden.
- Dragging the eraser cuts only the ink within its radius of the tip trail; a stroke splits into
  the pieces that remain on either side. One drag is one undo step.
- Holding a stylus side/eraser button erases temporarily without changing the pen tool; releasing
  it returns to writing. Both pointer button reports and evdev side-button events are read.
- The palette eraser uses the same partial-erasure gesture.

## Capabilities

### Modified Capabilities

- `ink-tools`: partial stroke erasing and temporary eraser with a stylus button.
- `desktop-ui`: paper-only mode fills the viewport.

## Not done

Erasing shape fills or pixel-level raster masks; stroke geometry remains vector polylines.
