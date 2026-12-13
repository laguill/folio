import { describe, expect, it } from "vitest";

import type { Point } from "./folio";
import { latencyLine, liveLine, percentile, strokeLine } from "./watch";

function point(x: number, pressure: number, time_us: number): Point {
  return { x, y: 0, pressure, tilt_x: -2.5, tilt_y: 4.5, time_us };
}

describe("strokeLine", () => {
  it("reports density, pressure spread and gaps", () => {
    const line = strokeLine([
      point(0, 0.2, 0),
      point(1, 0.6, 10_000),
      point(2, 0.9, 20_000),
      point(3, 0.4, 200_000),
    ]);
    expect(line).toContain("points=4");
    expect(line).toContain("cadence=15.0");
    expect(line).toContain("p=0.20..0.90");
    expect(line).toContain("gaps=1");
  });

  it("survives an empty or single-point stroke", () => {
    expect(strokeLine([])).toContain("points=0");
    expect(strokeLine([])).toContain("cadence=0.0");
    expect(strokeLine([point(0, 0.5, 5)])).toContain("points=1");
  });
});

describe("liveLine", () => {
  it("reports the newest sample", () => {
    const line = liveLine([point(0, 0.1, 0), point(1, 0.42, 5000)]);
    expect(line).toBe("live points=2 p=0.420 tilt=-2.5,4.5");
  });
});

describe("percentile", () => {
  it("uses the nearest rank", () => {
    const values = [3, 1, 4, 2, 5, 6, 7, 8, 9, 10];
    expect(percentile(values, 0.5)).toBe(5);
    expect(percentile(values, 0.95)).toBe(10);
    expect(percentile(values, 1)).toBe(10);
    expect(percentile([], 0.5)).toBe(0);
  });
});

describe("latencyLine", () => {
  it("reports p50, p95 and max", () => {
    const values = [4, 8, 15, 16, 23, 42];
    expect(latencyLine(values)).toBe("latency n=6 p50=15.0 p95=42.0 max=42.0");
    expect(latencyLine([])).toBe("latency n=0");
  });
});
