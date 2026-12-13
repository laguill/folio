import { describe, expect, it } from "vitest";

import { place } from "./resample";

/** Two anchors that map the raw range 0..1000 onto 0..500, and 0..500 onto 0..250. */
const from = { rawX: 0, rawY: 0, x: 0, y: 0 };
const to = { rawX: 1000, rawY: 500, x: 500, y: 250 };

describe("place", () => {
  it("maps a sample by each axis ratio", () => {
    const placed = place({ x: 250, y: 125 }, from, to);
    expect(placed.x).toBeCloseTo(125);
    expect(placed.y).toBeCloseTo(62.5);
  });

  it("keeps a sample inside the interval it belongs to", () => {
    const late = place({ x: 1600, y: -400 }, from, to);
    expect(late.x).toBe(500);
    expect(late.y).toBe(0);
  });

  it("does not divide by an axis that barely moved", () => {
    const still = { rawX: 1000, rawY: 0, x: 0, y: 0 };
    const moved = { rawX: 1001, rawY: 500, x: 400, y: 200 };
    const placed = place({ x: 1000, y: 250 }, still, moved);
    expect(placed.x).toBe(0);
    expect(placed.y).toBeCloseTo(100);
  });
});
