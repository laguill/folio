import { ERASE_RADIUS, strokeHit } from "./erase";
import type { Stroke } from "./folio";

/**
 * A page as pure data: its strokes and the snapshots that undo restores.
 *
 * The canvas keeps one of these and replaces it on every gesture, so the same rules can be
 * checked without a DOM. `src/oracles/page.oracle.test.ts` owns this module.
 */
export type PageState = {
  strokes: Stroke[];
  past: Stroke[][];
};

/** One user gesture, as the page sees it. */
export type Gesture =
  | { kind: "draw"; stroke: Stroke }
  | { kind: "erase"; x: number; y: number }
  | { kind: "undo" };

/** Undo depth, in gestures. Enough to fix a slip, small enough to stay cheap. */
export const HISTORY_LIMIT = 50;

export function emptyPage(): PageState {
  return { strokes: [], past: [] };
}

/** Applies one gesture. A gesture that changes nothing returns the same state object. */
export function applyGesture(state: PageState, gesture: Gesture): PageState {
  switch (gesture.kind) {
    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return { strokes: previous, past: state.past.slice(0, -1) };
    }
    case "erase": {
      const kept = eraseStrokes(state.strokes, gesture.x, gesture.y);
      if (kept.length === state.strokes.length) return state;
      return { strokes: kept, past: remember(state.past, state.strokes) };
    }
    case "draw":
      return {
        strokes: [...state.strokes, gesture.stroke],
        past: remember(state.past, state.strokes),
      };
  }
}

/** Every stroke the eraser leaves untouched, in order. */
export function eraseStrokes(strokes: Stroke[], x: number, y: number): Stroke[] {
  return strokes.filter((stroke) => !strokeHit(stroke.points, x, y, ERASE_RADIUS));
}

/** Appends a snapshot and drops the oldest ones beyond the limit. */
export function remember(past: Stroke[][], strokes: Stroke[]): Stroke[][] {
  const next = [...past, strokes];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}
