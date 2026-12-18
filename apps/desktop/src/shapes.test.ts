import { describe, expect, it } from "vitest";
import type { Point } from "./folio";
import { recognizeArrowGroup, recognizeShape } from "./shapes";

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

  it("recognises a wobbly square whose start retraces the left side", () => {
    const result = recognizeShape(
      gesture([
        [160, 130],
        [158, 174],
        [154, 132],
        [188, 120],
        [216, 128],
        [222, 180],
        [184, 184],
        [166, 172],
      ]),
    );

    expect(result?.kind).toBe("square");
  });

  it("recognises a wobbly open rectangle", () => {
    const result = recognizeShape(
      gesture([
        [40, 40],
        [39, 90],
        [42, 44],
        [94, 39],
        [152, 39],
        [163, 38],
        [164, 92],
        [104, 96],
        [82, 96],
        [48, 88],
      ]),
    );

    expect(result?.kind).toBe("rectangle");
  });

  it("keeps a small open letter-like loop as freehand", () => {
    const result = recognizeShape(
      gesture([
        [10, 10],
        [20, 8],
        [24, 16],
        [20, 24],
        [12, 22],
      ]),
    );

    expect(result).toBeNull();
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

  it("builds each diagram symbol from explicit selection", () => {
    const source = gesture([
      [60, 60],
      [240, 60],
      [240, 180],
      [60, 180],
      [60, 60],
    ]);
    const expected: Partial<Record<string, number>> = {
      diamond: 5,
      parallelogram: 5,
      hexagon: 7,
      star: 11,
    };
    for (const [kind, count] of Object.entries(expected)) {
      const result = recognizeShape(
        source,
        kind as "diamond" | "parallelogram" | "hexagon" | "star",
      );
      expect(result?.kind).toBe(kind);
      expect(result?.points).toHaveLength(count as number);
      const xs = result?.points.map((point) => point.x) ?? [];
      const ys = result?.points.map((point) => point.y) ?? [];
      expect(Math.min(...xs)).toBeCloseTo(60);
      expect(Math.max(...xs)).toBeCloseTo(240);
      expect(Math.min(...ys)).toBeCloseTo(60);
      expect(Math.max(...ys)).toBeCloseTo(180);
    }
  });

  it("recognises a sketched diamond", () => {
    const result = recognizeShape(
      gesture([
        [150, 60],
        [238, 148],
        [152, 240],
        [60, 150],
        [150, 60],
      ]),
    );
    expect(result?.kind).toBe("diamond");
  });

  it("recognises a parallelogram instead of a rectangle", () => {
    const result = recognizeShape(
      gesture([
        [80, 80],
        [250, 81],
        [220, 180],
        [50, 180],
        [80, 80],
      ]),
    );
    expect(result?.kind).toBe("parallelogram");
  });

  it("recognises a hexagon instead of an ellipse", () => {
    const result = recognizeShape(
      gesture([
        [110, 60],
        [190, 62],
        [240, 150],
        [190, 238],
        [110, 240],
        [60, 150],
        [110, 60],
      ]),
    );
    expect(result?.kind).toBe("hexagon");
  });

  it("recognises a closed five-branch star", () => {
    const coordinates: [number, number][] = [];
    for (let index = 0; index <= 10; index += 1) {
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      const radius = index % 2 === 0 ? 100 : 42;
      coordinates.push([150 + Math.cos(angle) * radius, 150 + Math.sin(angle) * radius]);
    }
    const result = recognizeShape(gesture(coordinates));
    expect(result?.kind).toBe("star");
  });

  it("assembles an arrow whose shaft and V head are separate strokes", () => {
    const shaft = gesture([
      [887, 315],
      [910, 359],
    ]);
    const head = gesture([
      [888, 355],
      [904, 374],
      [912, 375],
      [925, 335],
    ]);
    const result = recognizeArrowGroup([shaft], head);

    expect(result?.consumed).toBe(1);
    expect(result?.points).toHaveLength(5);
    expect(result?.points[0].x).toBeCloseTo(887);
    expect(result?.points[0].y).toBeCloseTo(315);
    expect(result?.points[1].y).toBeGreaterThan(359);
  });

  it("assembles an arrow when the head is drawn before the shaft", () => {
    const head = gesture([
      [138, 75],
      [175, 100],
      [140, 126],
    ]);
    const shaft = gesture([
      [100, 100],
      [160, 100],
    ]);
    const result = recognizeArrowGroup([head], shaft);

    expect(result?.consumed).toBe(1);
    expect(result?.points[0]).toMatchObject({ x: 100, y: 100 });
    expect(result?.points[1].x).toBeCloseTo(175, 1);
  });

  it("assembles an outlined arrow from two parallel sides and a head", () => {
    const result = recognizeArrowGroup(
      [
        gesture([
          [217, 278],
          [251, 221],
        ]),
        gesture([
          [240, 277],
          [262, 234],
        ]),
      ],
      gesture([
        [236, 217],
        [291, 185],
        [268, 239],
        [236, 217],
      ]),
    );

    expect(result?.consumed).toBe(2);
    expect(result?.points[0].x).toBeCloseTo(228.5, 1);
    expect(result?.points[0].y).toBeCloseTo(277.5, 1);
    expect(result?.points[1].x).toBeGreaterThan(280);
  });

  it("does not merge a line with an unrelated scribble", () => {
    const line = gesture([
      [10, 10],
      [110, 10],
    ]);
    const scribble = gesture([
      [300, 300],
      [350, 350],
      [300, 360],
      [350, 300],
    ]);
    expect(recognizeArrowGroup([line], scribble)).toBeNull();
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
