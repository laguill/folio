import { describe, expect, it } from "vitest";

import { MM, paperMarks, SEYES_MARGIN_MM } from "./paper-theme";

describe("paperMarks", () => {
  it("leaves plain paper empty", () => {
    expect(paperMarks("plain", 500, 500)).toEqual({
      fineRows: [],
      strongRows: [],
      columns: [],
      dots: [],
      margin: null,
    });
  });

  it("draws ruled lines every 8 mm", () => {
    const marks = paperMarks("ruled", 100, 80);
    expect(marks.strongRows).toHaveLength(2);
    expect(marks.strongRows[0]).toBeCloseTo(8 * MM, 5);
    expect(marks.fineRows).toEqual([]);
    expect(marks.columns).toEqual([]);
  });

  it("draws Séyès as 8 mm majors, 2 mm fines, 8 mm columns and a 32 mm red margin", () => {
    const width = 300;
    const height = 200;
    const marks = paperMarks("seyes", width, height);

    expect(marks.strongRows[0]).toBeCloseTo(8 * MM, 5);
    expect(marks.fineRows[0]).toBeCloseTo(2 * MM, 5);
    // 2 mm fines coincide with an 8 mm major every fourth step; those are skipped.
    expect(marks.fineRows.filter((row) => Math.abs(row - 8 * MM) < 0.5)).toEqual([]);
    expect(marks.fineRows[1]).toBeCloseTo(4 * MM, 5);
    expect(marks.columns[0]).toBeCloseTo(8 * MM, 5);
    expect(marks.margin).toBeCloseTo(SEYES_MARGIN_MM * MM, 5);
  });

  it("draws petits carreaux every 5 mm on both axes", () => {
    const marks = paperMarks("grid", 60, 60);
    expect(marks.strongRows[0]).toBeCloseTo(5 * MM, 5);
    expect(marks.columns[0]).toBeCloseTo(5 * MM, 5);
  });

  it("places bullet dots on the 5 mm intersections", () => {
    const marks = paperMarks("dots", 60, 60);
    expect(marks.dots.length).toBeGreaterThan(0);
    expect(marks.dots[0].x).toBeCloseTo(5 * MM, 5);
    expect(marks.dots[0].y).toBeCloseTo(5 * MM, 5);
  });

  it("drops a margin wider than the sheet and never marks the edge", () => {
    const narrow = paperMarks("seyes", 20, 60);
    expect(narrow.margin).toBeNull();
    for (const row of [...narrow.strongRows, ...narrow.fineRows]) expect(row).toBeLessThan(60);
  });
});
