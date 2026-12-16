import { describe, expect, it } from "vitest";

import { PAPER_THEMES, paperGeometry } from "./paper-theme";

describe("paperGeometry", () => {
  it("leaves plain paper empty", () => {
    expect(paperGeometry("plain", 500, 500)).toEqual({ rows: [], columns: [] });
  });

  it("draws rows only on ruled paper", () => {
    const geometry = paperGeometry("ruled", 100, 100);
    expect(geometry.rows).toEqual([34, 68]);
    expect(geometry.columns).toEqual([]);
  });

  it("draws squares on both grid themes, at their own spacing", () => {
    const grid = paperGeometry("grid", 60, 60);
    expect(grid.rows).toEqual([28, 56]);
    expect(grid.columns).toEqual([28, 56]);

    const small = paperGeometry("small-grid", 45, 45);
    expect(small.rows).toEqual([14, 28, 42]);
    expect(small.columns).toEqual([14, 28, 42]);
  });

  it("puts bullet dots on every intersection", () => {
    const dots = paperGeometry("bullets", 45, 25);
    expect(dots.rows).toEqual([20]);
    expect(dots.columns).toEqual([20, 40]);
  });

  it("never draws on the edge of the page", () => {
    for (const theme of Object.keys(PAPER_THEMES) as (keyof typeof PAPER_THEMES)[]) {
      const { rows, columns } = paperGeometry(theme, 100, 100);
      expect(rows.every((row) => row < 100)).toBe(true);
      expect(columns.every((column) => column < 100)).toBe(true);
    }
  });
});
