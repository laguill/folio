import { describe, expect, it } from "vitest";
import type { Stroke } from "../folio";
import { AnnotationHistory } from "./history";

function stroke(x: number, color = "#dc2626"): Stroke {
  return {
    color,
    points: [
      {
        x,
        y: x + 1,
        pressure: 0.5,
        tilt_x: 0,
        tilt_y: 0,
        time_us: x,
      },
    ],
  };
}

describe("AnnotationHistory", () => {
  it("starts empty and ephemeral", () => {
    const history = new AnnotationHistory();

    expect(history.snapshot()).toMatchObject({ strokeCount: 0, canUndo: false, canRedo: false });
    expect(history.toSession(800, 600)).toMatchObject({
      format: "folio.annotations/1",
      version: 1,
      width: 800,
      height: 600,
      strokes: [],
    });
  });

  it("undoes and redoes a stroke", () => {
    const history = new AnnotationHistory();
    history.addStroke(stroke(1));

    expect(history.snapshot().strokeCount).toBe(1);
    expect(history.undo()).toBe(true);
    expect(history.snapshot()).toMatchObject({ strokeCount: 0, canUndo: false, canRedo: true });
    expect(history.redo()).toBe(true);
    expect(history.snapshot()).toMatchObject({ strokeCount: 1, canUndo: true, canRedo: false });
  });

  it("restores every stroke when undoing a clear", () => {
    const history = new AnnotationHistory();
    history.addStroke(stroke(1));
    history.addStroke(stroke(2, "#2563eb"));
    history.clear();

    expect(history.snapshot().strokeCount).toBe(0);
    expect(history.undo()).toBe(true);
    expect(history.snapshot().strokes.map((item) => item.color)).toEqual(["#dc2626", "#2563eb"]);
    expect(history.redo()).toBe(true);
    expect(history.snapshot().strokeCount).toBe(0);
  });

  it("does not push an empty clear onto the history", () => {
    const history = new AnnotationHistory();

    expect(history.clear()).toBe(false);
    expect(history.snapshot().canUndo).toBe(false);
  });

  it("drops redo after a new action", () => {
    const history = new AnnotationHistory();
    history.addStroke(stroke(1));
    history.undo();
    expect(history.snapshot().canRedo).toBe(true);

    history.addStroke(stroke(2));

    expect(history.snapshot().canRedo).toBe(false);
    expect(history.snapshot().strokes[0].points[0].x).toBe(2);
  });

  it("does not let callers mutate stored strokes by reference", () => {
    const history = new AnnotationHistory();
    const input = stroke(5);
    history.addStroke(input);
    input.points[0].x = 999;
    input.color = "#000000";

    const snapshot = history.snapshot();
    expect(snapshot.strokes[0].points[0].x).toBe(5);
    expect(snapshot.strokes[0].color).toBe("#dc2626");

    snapshot.strokes[0].points[0].x = 123;
    expect(history.snapshot().strokes[0].points[0].x).toBe(5);
  });

  it("replaces a restored session and resets the stacks", () => {
    const history = new AnnotationHistory();
    history.addStroke(stroke(1));
    history.replace([stroke(7), stroke(8)]);

    expect(history.snapshot()).toMatchObject({ strokeCount: 2, canUndo: false, canRedo: false });
    expect(history.toSession(100, 200).strokes.map((item) => item.points[0].x)).toEqual([7, 8]);
  });
});
