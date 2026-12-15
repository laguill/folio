import { describe, expect, it } from "vitest";

import { strokeHit } from "./erase";

function line(): {
  x: number;
  y: number;
  pressure: number;
  tilt_x: number;
  tilt_y: number;
  time_us: number;
}[] {
  return [
    { x: 0, y: 0, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 0 },
    { x: 100, y: 0, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1000 },
  ];
}

describe("strokeHit", () => {
  it("hits within the radius of a segment, not only of its ends", () => {
    expect(strokeHit(line(), 50, 4, 12)).toBe(true);
    expect(strokeHit(line(), 50, 40, 12)).toBe(false);
  });

  it("measures to the segment and not to the infinite line", () => {
    expect(strokeHit(line(), 300, 0, 12)).toBe(false);
    expect(strokeHit(line(), -300, 0, 12)).toBe(false);
  });

  it("handles a single point and an empty stroke", () => {
    const dot = [{ x: 10, y: 10, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 0 }];
    expect(strokeHit(dot, 12, 12, 12)).toBe(true);
    expect(strokeHit(dot, 60, 60, 12)).toBe(false);
    expect(strokeHit([], 0, 0)).toBe(false);
  });
});
