import { oracleProperty, pass, violation } from "@tanstack/oracles";

import type { Stroke } from "../folio";
import { applyGesture } from "../page-ops";

/**
 * Oracle for the eraser's geometry.
 *
 * Production clips each stroke segment analytically at the eraser radius. The model walks the
 * original line at a fixed step, keeps the samples whose distance to the eraser trail is beyond
 * the radius, and sums the length they represent. The two algorithms are independent, and a
 * 2 px tolerance absorbs the model's fixed-step error while still catching a missing cut, a cut
 * on the wrong side, or a stroke removed whole.
 */

type Case = {
  name: string;
  /** Polyline of the stroke, in page pixels. */
  points: [number, number][];
  /** Path of the eraser tip, in page pixels. */
  path: [number, number][];
};

const STEP = 0.25;
const RADIUS = 12;
const TOLERANCE = 2;

function distanceToSegment(
  x: number,
  y: number,
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(x - ax, y - ay);
  const ratio = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared));
  return Math.hypot(x - (ax + ratio * dx), y - (ay + ratio * dy));
}

function distanceToPath(x: number, y: number, path: [number, number][]): number {
  if (path.length === 1) return Math.hypot(x - path[0][0], y - path[0][1]);
  let closest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < path.length; index += 1) {
    closest = Math.min(closest, distanceToSegment(x, y, path[index - 1], path[index]));
  }
  return closest;
}

/** Remaining ink length predicted by sampling, independent of the clipping math. */
function modelLength(entry: Case): number {
  let kept = 0;
  for (let index = 1; index < entry.points.length; index += 1) {
    const [ax, ay] = entry.points[index - 1];
    const [bx, by] = entry.points[index];
    const length = Math.hypot(bx - ax, by - ay);
    if (length === 0) continue;
    const parts = Math.max(1, Math.ceil(length / STEP));
    for (let part = 0; part < parts; part += 1) {
      const ratio = (part + 0.5) / parts;
      const x = ax + (bx - ax) * ratio;
      const y = ay + (by - ay) * ratio;
      if (distanceToPath(x, y, entry.path) > RADIUS) kept += length / parts;
    }
  }
  return kept;
}

function lengthOf(strokes: Stroke[]): number {
  let total = 0;
  for (const stroke of strokes) {
    for (let index = 1; index < stroke.points.length; index += 1) {
      const from = stroke.points[index - 1];
      const to = stroke.points[index];
      total += Math.hypot(to.x - from.x, to.y - from.y);
    }
  }
  return total;
}

function strokeFrom(entry: Case): Stroke {
  return {
    color: "#2563eb",
    points: entry.points.map(([x, y], index) => ({
      x,
      y,
      pressure: 0.5,
      tilt_x: 0,
      tilt_y: 0,
      time_us: index * 1_000,
    })),
  };
}

const cases: ReadonlyArray<Case> = [
  {
    name: "tip on the middle of the segment",
    points: [
      [0, 0],
      [100, 0],
    ],
    path: [[50, 4]],
  },
  {
    name: "tip past the end",
    points: [
      [0, 0],
      [100, 0],
    ],
    path: [[160, 0]],
  },
  {
    name: "tip before the start",
    points: [
      [0, 0],
      [100, 0],
    ],
    path: [[-40, 0]],
  },
  {
    name: "tip far above",
    points: [
      [0, 0],
      [100, 0],
    ],
    path: [[50, 60]],
  },
  {
    name: "corner of an L",
    points: [
      [0, 0],
      [60, 0],
      [60, 60],
    ],
    path: [[58, 4]],
  },
  {
    name: "inside the L, away from both arms",
    points: [
      [0, 0],
      [60, 0],
      [60, 60],
    ],
    path: [[30, 30]],
  },
  {
    name: "diagonal",
    points: [
      [0, 0],
      [80, 80],
    ],
    path: [[40, 44]],
  },
  {
    name: "a drag along the stroke",
    points: [
      [0, 0],
      [120, 0],
    ],
    path: [
      [30, 0],
      [90, 0],
    ],
  },
  {
    name: "a drag crossing the stroke",
    points: [
      [0, 0],
      [100, 0],
    ],
    path: [
      [50, -30],
      [50, 30],
    ],
  },
  {
    name: "single dot",
    points: [
      [20, 20],
      [20, 20],
    ],
    path: [[24, 24]],
  },
  {
    name: "single dot, far",
    points: [
      [20, 20],
      [20, 20],
    ],
    path: [[60, 60]],
  },
  {
    name: "vertical, tip to the side",
    points: [
      [0, 0],
      [0, 120],
    ],
    path: [[5, 60]],
  },
];

oracleProperty({
  id: "eraser-geometry",
  law: {
    statement:
      "The eraser removes only the ink within its radius of the tip trail and keeps at least the two remaining pieces of a cut stroke, split at the radius boundary.",
    authority: "owner request: erase only part of a stroke with the eraser or a stylus button.",
    limits: `Remaining ink length is compared within ${TOLERANCE} px; the model samples the line at ${STEP} px and the eraser trail is piecewise linear.`,
  },
  histories: {
    enumerated: cases,
    states: [],
  },
  label: (entry) => entry.name,
  model: (entry) => Math.round(modelLength(entry) * 10) / 10,
  driver: (entry, observe) => {
    const state = applyGesture(
      { strokes: [strokeFrom(entry)], past: [] },
      { kind: "erase", path: entry.path.map(([x, y]) => ({ x, y })) },
    );
    observe("remaining-length", Math.round(lengthOf(state.strokes) * 10) / 10);
  },
  check: (_entry, observations, expected) => {
    const observed = observations.find((item) => item.checkpoint === "remaining-length");
    const actual = observed?.value;
    if (typeof actual === "number" && Math.abs(actual - expected) <= TOLERANCE) return pass;
    return violation(
      "remaining-length",
      "the remaining ink length differs from the length left outside the eraser radius",
      "eraser-geometry",
      { actual, expected },
    );
  },
  calibrations: [
    {
      name: "a page that erased the stroke whole",
      law: "eraser-geometry",
      history: { enumerated: 0 },
      corrupt: (trace) =>
        trace.map((observation) => ({ checkpoint: observation.checkpoint, value: 0 })),
    },
  ],
  owns: ["src/erase.ts", "src/page-ops.ts"],
});
