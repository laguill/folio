import { describe, expect, it } from "vitest";
import type { Point } from "./folio";
import { recognizeShape } from "./shapes";

function gesture(coordinates: [number, number][]): Point[] {
  return coordinates.map(([x, y], index) => ({
    x,
    y,
    pressure: 0.5,
    tilt_x: 0,
    tilt_y: 0,
    time_us: index * 1_000,
  }));
}

function sampled(center: [number, number], radiusX: number, radiusY: number): Point[] {
  const coordinates: [number, number][] = [];
  for (let index = 0; index <= 64; index += 1) {
    const angle = (index / 64) * Math.PI * 2;
    coordinates.push([
      center[0] + Math.cos(angle) * radiusX,
      center[1] + Math.sin(angle) * radiusY,
    ]);
  }
  return gesture(coordinates);
}

describe("recognizeShape", () => {
  it("turns a closed four-corner sketch into a square", () => {
    const result = recognizeShape(
      gesture([
        [100, 100],
        [202, 103],
        [200, 201],
        [98, 198],
        [100, 100],
      ]),
    );

    expect(result?.kind).toBe("square");
    expect(result?.points).toHaveLength(5);
    const xs = result?.points.map((point) => point.x) ?? [];
    const ys = result?.points.map((point) => point.y) ?? [];
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(Math.max(...ys) - Math.min(...ys));
  });

  it("keeps a wide rectangle rectangular", () => {
    const result = recognizeShape(
      gesture([
        [80, 100],
        [340, 102],
        [338, 190],
        [82, 188],
        [80, 100],
      ]),
    );

    expect(result?.kind).toBe("rectangle");
  });

  it("recognises an ellipse and a near-round circle", () => {
    expect(recognizeShape(sampled([200, 150], 120, 70))?.kind).toBe("ellipse");
    expect(recognizeShape(sampled([200, 150], 80, 79))?.kind).toBe("circle");
  });

  it("keeps the three vertices of a triangle", () => {
    const result = recognizeShape(
      gesture([
        [100, 220],
        [200, 80],
        [300, 220],
        [100, 220],
      ]),
    );

    expect(result?.kind).toBe("triangle");
    expect(result?.points).toHaveLength(4);
  });

  it("recognises a straight line", () => {
    const result = recognizeShape(
      gesture([
        [10, 10],
        [110, 12],
        [210, 10],
      ]),
    );

    expect(result?.kind).toBe("line");
    expect(result?.points).toHaveLength(2);
  });

  it("recognises a one-stroke arrow and places the head at the tip", () => {
    const result = recognizeShape(
      gesture([
        [0, 0],
        [200, 0],
        [170, 25],
        [200, 0],
        [170, -25],
      ]),
    );

    expect(result?.kind).toBe("arrow");
    expect(result?.points).toHaveLength(5);
    expect(result?.points[1]).toMatchObject({ x: 200, y: 0 });
  });

  it("builds an explicit arrow from tail to tip", () => {
    const source = gesture([
      [20, 30],
      [220, 30],
    ]);
    const result = recognizeShape(source, "arrow");

    expect(result?.kind).toBe("arrow");
    expect(result?.points[0]).toMatchObject({ x: 20, y: 30 });
    expect(result?.points[1]).toMatchObject({ x: 220, y: 30 });
  });

  it("leaves an open scribble as freehand ink", () => {
    const result = recognizeShape(
      gesture([
        [0, 0],
        [50, 50],
        [100, 0],
        [150, 50],
        [200, 0],
      ]),
    );

    expect(result).toBeNull();
  });

  it("keeps generated timestamps non-decreasing", () => {
    const result = recognizeShape(
      gesture([
        [80, 80],
        [240, 82],
        [238, 240],
        [82, 238],
        [80, 80],
      ]),
    );

    const times = result?.points.map((point) => point.time_us) ?? [];
    expect(times.length).toBeGreaterThan(1);
    expect(times.every((time, index) => index === 0 || time >= times[index - 1])).toBe(true);
  });
});
