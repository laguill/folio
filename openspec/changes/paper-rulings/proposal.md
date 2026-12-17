# Proposal

## Why

The first paper change offered screen-white sheets and pixel grids. The owner found the white
aggressive rather than cosy, and expected the rulings of a real school notebook: Séyès with 8 mm
squares, 2 mm guide lines and a red margin, 5 mm petits carreaux, 8 mm ruled lines.

## What Changes

- Rulings are computed in millimetres, not pixels: Séyès (8 mm majors, three 2 mm fines per row,
  8 mm columns, red margin at 32 mm), petits carreaux (5 mm grid), ruled (8 mm), dots (5 mm), plain.
- The sheet tone defaults to warm cream, with five soft tones to choose from and the colour picker
  kept for anything else. White is no longer a default.
- A test checks the ruling geometry in millimetres, including that a fine line coinciding with a
  major is not drawn twice.

## Capabilities

### Modified Capabilities

- `paper`: the themes become real rulings with their standard dimensions, and the tone becomes soft
  by default.

## Not done

Paper size (A4, infinite), multiple pages and page-turn animations are separate changes.
