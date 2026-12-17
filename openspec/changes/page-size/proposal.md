# Proposal

## Why

The page took the size of the window, so it was never A4, never A5 and could not grow beyond the
screen. The owner asked to choose the page format, including an infinite page.

## What Changes

- A page size selector: A4 (210 × 297 mm), A5 (148 × 210 mm) or infinite.
- A4 and A5 are fixed sheets in CSS pixels at 96 dpi, centred on a desk with a shadow and scrollable
  when taller than the window. Infinite keeps filling the shell, as before.
- The chosen size is remembered; opening a saved page adopts the size its dimensions match.

## Capabilities

### New Capabilities

- `page-size`: fixed paper formats or an infinite sheet.

## Not done

Multiple pages and turn animations.
