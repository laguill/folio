# Proposal

## Why

The page is a blank white rectangle. The owner asked for the sheets a notebook actually has: wide
ruled, squares, small squares, bullet journal dots, or plain, on a warm paper tone rather than
screen white. Writing feel includes what the page looks like before the first stroke.

## What Changes

- `src/paper-theme.ts` defines five themes with their spacing, computes where the marks fall, and
  paints the sheet under the ink.
- The canvas paints the sheet on every full redraw, so resizing, undo and reopening keep the same
  paper.
- The toolbar gains a paper selector and a sheet colour, saved in `localStorage` as a display
  preference.
- The default is warm cream with wide ruled lines, the cosy reference.

## Capabilities

### New Capabilities

- `paper`: the sheet's style and tone, chosen in the app and remembered.

### Modified Capabilities

None. The `.folio` format is untouched: a page holds strokes, and the same page can be displayed on
any paper.

## Impact

- `apps/desktop/src/paper-theme.ts`, `paper.ts`, `App.tsx`, locales, `paper-theme.test.ts`, and the
  paper mocks in `App.test.tsx` and `paper.test.ts`.

## Not done

The theme is an app preference, not page content: opening the same file on another machine shows that
machine's paper. Storing it per page needs a format field and a version bump.
