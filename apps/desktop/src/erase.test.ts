import { describe, expect, it } from "vitest";
import { ERASE_RADIUS, eraseStrokes, strokeHit } from "./erase";
import type { Point, Stroke } from "./folio";

function point(x: number, y: number, pressure = 0.5, time_us = 0): Point {
  return { x, y, pressure, tilt_x: 0, tilt_y: 0, time_us };
}

function stroke(points: Point[], color = "#2563eb"): Stroke {
  return { points, color };
}

function horizontal(from: number, to: number): Stroke {
  return stroke([point(from, 0, 0.2, 0), point(to, 0, 0.8, 1000)]);
}

describe("strokeHit", () => {
  it("hits within the radius of a segment, not only of its ends", () => {
    expect(strokeHit(horizontal(0, 100).points, 50, 4, 12)).toBe(true);
    expect(strokeHit(horizontal(0, 100).points, 50, 40, 12)).toBe(false);
  });

  it("measures to the segment and not to the infinite line", () => {
    expect(strokeHit(horizontal(0, 100).points, 300, 0, 12)).toBe(false);
    expect(strokeHit(horizontal(0, 100).points, -300, 0, 12)).toBe(false);
  });

  it("handles a single point and an empty stroke", () => {
    const dot = [point(10, 10)];
    expect(strokeHit(dot, 12, 12, 12)).toBe(true);
    expect(strokeHit(dot, 60, 60, 12)).toBe(false);
    expect(strokeHit([], 0, 0)).toBe(false);
  });
});

describe("eraseStrokes", () => {
  it("cuts only the covered part of a straight stroke", () => {
    const result = eraseStrokes([horizontal(0, 100)], [{ x: 50, y: 0 }]);

    expect(result).toHaveLength(2);
    expect(result[0].color).toBe("#2563eb");
    expect(result[0].points[0].x).toBe(0);
    expect(result[0].points.at(-1)?.x).toBeCloseTo(50 - ERASE_RADIUS, 5);
    expect(result[1].points[0].x).toBeCloseTo(50 + ERASE_RADIUS, 5);
    expect(result[1].points.at(-1)?.x).toBe(100);
  });

  it("erases a continuous trail even when the samples are far apart", () => {
    const result = eraseStrokes(
      [horizontal(0, 200)],
      [
        { x: 40, y: 0 },
        { x: 160, y: 0 },
      ],
    );

    expect(result).toHaveLength(2);
    expect(result[0].points.at(-1)?.x).toBeCloseTo(40 - ERASE_RADIUS, 5);
    expect(result[1].points[0].x).toBeCloseTo(160 + ERASE_RADIUS, 5);
  });

  it("shortens a stroke when the tip crosses one end", () => {
    const result = eraseStrokes([horizontal(0, 100)], [{ x: 95, y: 0 }]);

    expect(result).toHaveLength(1);
    expect(result[0].points.at(-1)?.x).toBeCloseTo(95 - ERASE_RADIUS, 5);
  });

  it("removes the stroke when the tip covers it whole", () => {
    const result = eraseStrokes([horizontal(0, 20)], [{ x: 10, y: 0 }]);

    expect(result).toHaveLength(0);
  });

  it("returns the same array when the tip misses every stroke", () => {
    const strokes = [horizontal(0, 100)];
    const result = eraseStrokes(strokes, [{ x: 50, y: 100 }]);

    expect(result).toBe(strokes);
  });

  it("keeps a dot outside the radius and removes one inside", () => {
    const dot = stroke([point(10, 10)]);
    expect(eraseStrokes([dot], [{ x: 60, y: 60 }])).toEqual([dot]);
    expect(eraseStrokes([dot], [{ x: 15, y: 15 }])).toHaveLength(0);
  });

  it("interpolates pressure and time at the cut endpoints", () => {
    const result = eraseStrokes([horizontal(0, 100)], [{ x: 50, y: 0 }]);
    const left = result[0].points.at(-1);
    const right = result[1].points[0];

    expect(left?.pressure).toBeCloseTo(0.2 + 0.6 * ((50 - ERASE_RADIUS) / 100), 5);
    expect(right?.pressure).toBeCloseTo(0.2 + 0.6 * ((50 + ERASE_RADIUS) / 100), 5);
    expect(left?.time_us).toBe(Math.round(1000 * ((50 - ERASE_RADIUS) / 100)));
    expect(right?.time_us).toBe(Math.round(1000 * ((50 + ERASE_RADIUS) / 100)));
  });
});
