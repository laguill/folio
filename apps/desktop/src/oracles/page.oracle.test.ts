import { differs, oracleProperty, pass } from "@tanstack/oracles";

import type { Stroke } from "../folio";
import { applyGesture, type Gesture, type PageState } from "../page-ops";

/**
 * Oracles for the page state machine.
 *
 * The law is the promise, the model is an independent simulation written with plain arrays of
 * identifiers, and the driver runs the real `page-ops` module. The model never imports
 * production: it restates the rule, so a defect on either side shows as a disagreement.
 */

/** One action of a history, small enough to read in a failure report. */
type Action =
  | { kind: "draw"; id: string; at: number }
  | { kind: "compose"; id: string; at: number; consume: number }
  | { kind: "erase"; id: string; at: number }
  | { kind: "undo" };

/**
 * Stroke geometry: a short horizontal line centred on the probe, so an erase either removes it
 * whole or misses it, and the model's identifier list stays exact.
 */
function strokeFor(action: { id: string; at: number }): Stroke {
  return {
    color: action.id,
    points: [
      { x: 14, y: action.at, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 0 },
      { x: 26, y: action.at, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1_000 },
    ],
  };
}

function gestureFor(action: Action): Gesture {
  if (action.kind === "undo") return { kind: "undo" };
  if (action.kind === "erase") {
    return { kind: "erase", path: [{ x: 20, y: action.at }] };
  }
  if (action.kind === "compose") {
    return { kind: "compose", consume: action.consume, stroke: strokeFor(action) };
  }
  return { kind: "draw", stroke: strokeFor(action) };
}

/** The model's own undo limit, restated rather than imported. */
const MODEL_HISTORY_LIMIT = 50;

/**
 * Expected stroke identifiers after each action.
 *
 * Written as plain string arrays: no Stroke, no PageState, nothing from production.
 */
function expectedStrokeIds(history: ReadonlyArray<Action>): string[][] {
  let strokes: string[] = [];
  let past: string[][] = [];
  const observed: string[][] = [];
  for (const action of history) {
    if (action.kind === "undo") {
      const previous = past[past.length - 1];
      if (previous) {
        strokes = [...previous];
        past = past.slice(0, -1);
      }
    } else if (action.kind === "compose") {
      if (action.consume >= 1 && strokes.length >= action.consume) {
        past = [...past, [...strokes]];
        if (past.length > MODEL_HISTORY_LIMIT) past = past.slice(past.length - MODEL_HISTORY_LIMIT);
        strokes = [...strokes.slice(0, strokes.length - action.consume), action.id];
      }
    } else if (action.kind === "erase") {
      // A stroke is erased when the probe sits on its line: same y, x inside the segment.
      const kept = strokes.filter((id) => {
        const drawn = history.find((item) => item.kind === "draw" && item.id === id);
        return drawn?.kind !== "draw" || drawn.at !== action.at;
      });
      if (kept.length !== strokes.length) {
        past = [...past, [...strokes]];
        if (past.length > MODEL_HISTORY_LIMIT) past = past.slice(past.length - MODEL_HISTORY_LIMIT);
        strokes = kept;
      }
    } else {
      past = [...past, [...strokes]];
      if (past.length > MODEL_HISTORY_LIMIT) past = past.slice(past.length - MODEL_HISTORY_LIMIT);
      strokes = [...strokes, action.id];
    }
    observed.push([...strokes]);
  }
  return observed;
}

const histories: ReadonlyArray<ReadonlyArray<Action>> = [
  [],
  [{ kind: "draw", id: "a", at: 10 }],
  [{ kind: "draw", id: "a", at: 10 }, { kind: "undo" }],
  [{ kind: "draw", id: "a", at: 10 }, { kind: "draw", id: "b", at: 30 }, { kind: "undo" }],
  [
    { kind: "draw", id: "a", at: 10 },
    { kind: "draw", id: "b", at: 30 },
    { kind: "undo" },
    { kind: "undo" },
  ],
  [{ kind: "draw", id: "a", at: 10 }, { kind: "undo" }, { kind: "undo" }],
  [{ kind: "draw", id: "a", at: 10 }, { kind: "erase", id: "a", at: 10 }, { kind: "undo" }],
  [{ kind: "draw", id: "a", at: 10 }, { kind: "erase", id: "a", at: 99 }, { kind: "undo" }],
  [
    { kind: "draw", id: "a", at: 10 },
    { kind: "draw", id: "b", at: 30 },
    { kind: "compose", id: "c", at: 30, consume: 2 },
    { kind: "undo" },
    { kind: "undo" },
  ],
  [
    { kind: "draw", id: "a", at: 10 },
    { kind: "compose", id: "b", at: 10, consume: 2 },
  ],
  [
    { kind: "draw", id: "a", at: 10 },
    { kind: "undo" },
    { kind: "draw", id: "b", at: 30 },
    { kind: "undo" },
  ],
  // Boundary: more gestures than the undo limit keeps.
  [
    ...Array.from({ length: 60 }, (_, index) => ({
      kind: "draw" as const,
      id: `s${index}`,
      at: index * 2,
    })),
    ...Array.from({ length: 60 }, () => ({ kind: "undo" as const })),
  ],
];

oracleProperty({
  id: "page-undo",
  law: {
    statement:
      "Undo restores the exact stroke list that preceded the last effective gesture, and a gesture that changes nothing leaves no undo step.",
    authority:
      "docs/prd.md v1 scope, and the notebook-ui change: write, undo, never lose a stroke.",
    limits:
      "Gestures that draw, compose or erase are the only ones covered; the canvas, colours and the file format are not. The model restates the undo limit instead of reading it.",
  },
  histories: {
    enumerated: histories,
    states: [],
  },
  label: (history) => `${history.length} gestures`,
  model: (history) => expectedStrokeIds(history),
  driver: (history, observe) => {
    let state: PageState = { strokes: [], past: [] };
    history.forEach((action, index) => {
      state = applyGesture(state, gestureFor(action));
      observe(
        `after-${index}`,
        state.strokes.map((stroke) => stroke.color),
      );
    });
  },
  check: (_history, observations, expected) => {
    for (let index = 0; index < expected.length; index += 1) {
      const checkpoint = `after-${index}`;
      const observed = observations.find((item) => item.checkpoint === checkpoint);
      const verdict = differs(checkpoint, "page-undo", observed?.value, expected[index]);
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a stroke list that kept the undone stroke",
      law: "page-undo",
      history: { enumerated: 4 },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === "after-2"
            ? { checkpoint: observation.checkpoint, value: ["a", "b"] }
            : observation,
        ),
    },
  ],
  owns: ["src/page-ops.ts"],
});
