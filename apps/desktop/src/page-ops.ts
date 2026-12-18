import { type ErasePoint, eraseStrokes } from "./erase";
import type { Stroke } from "./folio";

export { eraseStrokes };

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

/** One user gesture, as the page sees it. An eraser drag is one gesture with its whole path. */
export type Gesture =
  | { kind: "draw"; stroke: Stroke }
  | { kind: "compose"; consume: number; stroke: Stroke }
  | { kind: "erase"; path: ReadonlyArray<ErasePoint> }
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
      const kept = eraseStrokes(state.strokes, gesture.path);
      if (kept === state.strokes) return state;
      return { strokes: kept, past: remember(state.past, state.strokes) };
    }
    case "compose": {
      if (gesture.consume < 1 || state.strokes.length < gesture.consume) return state;
      const strokes = [
        ...state.strokes.slice(0, state.strokes.length - gesture.consume),
        gesture.stroke,
      ];
      return { strokes, past: remember(state.past, state.strokes) };
    }
    case "draw":
      return {
        strokes: [...state.strokes, gesture.stroke],
        past: remember(state.past, state.strokes),
      };
  }
}

/** Appends a snapshot and drops the oldest ones beyond the limit. */
export function remember(past: Stroke[][], strokes: Stroke[]): Stroke[][] {
  const next = [...past, strokes];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}
