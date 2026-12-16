import { differs, oracleProperty, pass } from "@tanstack/oracles";

import type { Stroke } from "../folio";
import { applyGesture } from "../page-ops";

/**
 * Oracle for the eraser's geometry.
 *
 * Production measures the distance to each segment by projection. The model walks the same line
 * at a fixed step and keeps the smallest distance it meets, which is a different algorithm: a
 * projection defect and a sampling defect are unlikely to agree. Cases that sit within 2 px of
 * the radius are left out, so a rounding difference cannot make the property flaky; `limits`
 * says so.
 */

type Case = {
  name: string;
  /** Polyline of the stroke, in page pixels. */
  points: [number, number][];
  /** Where the eraser tip lands. */
  probe: [number, number];
};

const STEP = 0.25;
const RADIUS = 12;
const GUARD = 2;

function modelHits(entry: Case): boolean {
  let closest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < entry.points.length; index += 1) {
    const [ax, ay] = entry.points[index - 1];
    const [bx, by] = entry.points[index];
    const length = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(length / STEP));
    for (let step = 0; step <= steps; step += 1) {
      const ratio = step / steps;
      const x = ax + (bx - ax) * ratio;
      const y = ay + (by - ay) * ratio;
      closest = Math.min(closest, Math.hypot(entry.probe[0] - x, entry.probe[1] - y));
    }
  }
  return closest <= RADIUS;
}

function strokeFrom(entry: Case): Stroke {
  return {
    color: "s",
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
    name: "tip on the segment",
    points: [
      [0, 0],
      [100, 0],
    ],
    probe: [50, 4],
  },
  {
    name: "tip past the end",
    points: [
      [0, 0],
      [100, 0],
    ],
    probe: [160, 0],
  },
  {
    name: "tip before the start",
    points: [
      [0, 0],
      [100, 0],
    ],
    probe: [-40, 0],
  },
  {
    name: "tip far above",
    points: [
      [0, 0],
      [100, 0],
    ],
    probe: [50, 60],
  },
  {
    name: "corner of an L",
    points: [
      [0, 0],
      [60, 0],
      [60, 60],
    ],
    probe: [58, 4],
  },
  {
    name: "inside the L, away from both arms",
    points: [
      [0, 0],
      [60, 0],
      [60, 60],
    ],
    probe: [30, 30],
  },
  {
    name: "diagonal",
    points: [
      [0, 0],
      [80, 80],
    ],
    probe: [40, 44],
  },
  {
    name: "single dot",
    points: [
      [20, 20],
      [20, 20],
    ],
    probe: [24, 24],
  },
  {
    name: "single dot, far",
    points: [
      [20, 20],
      [20, 20],
    ],
    probe: [60, 60],
  },
  {
    name: "vertical, tip to the side",
    points: [
      [0, 0],
      [0, 120],
    ],
    probe: [5, 60],
  },
];

oracleProperty({
  id: "eraser-geometry",
  law: {
    statement:
      "The eraser removes a stroke exactly when the tip comes within the eraser radius of the drawn line, including between two sampled points.",
    authority: "notebook-ui change: the eraser removes a whole stroke under the tip.",
    limits: `Cases within ${GUARD} px of the radius are excluded, the model samples the line at ${STEP} px, and only single-stroke pages are covered.`,
  },
  histories: {
    enumerated: cases,
    states: [],
  },
  label: (entry) => entry.name,
  model: (entry) => (modelHits(entry) ? 0 : 1),
  driver: (entry, observe) => {
    const state = applyGesture(
      { strokes: [strokeFrom(entry)], past: [] },
      { kind: "erase", x: entry.probe[0], y: entry.probe[1] },
    );
    observe("strokes-left", state.strokes.length);
  },
  check: (_entry, observations, expected) => {
    const observed = observations.find((item) => item.checkpoint === "strokes-left");
    return differs("strokes-left", "eraser-geometry", observed?.value, expected) ?? pass;
  },
  calibrations: [
    {
      name: "a page that kept the erased stroke",
      law: "eraser-geometry",
      history: { enumerated: 0 },
      corrupt: (trace) =>
        trace.map((observation) => ({ checkpoint: observation.checkpoint, value: 1 })),
    },
  ],
  owns: ["src/erase.ts", "src/page-ops.ts"],
});
