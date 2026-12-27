import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Page } from "./folio";
import { Paper } from "./paper";
import { clearEraseHolds, setEraseHold } from "./tablet-buttons";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function fakeContext(): CanvasRenderingContext2D {
  return {
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: "",
    strokeStyle: "",
    lineCap: "butt",
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
}

type PointerOptions = {
  button?: number;
  buttons?: number;
  pointerType?: string;
};

function pointer(
  type: string,
  x: number,
  y: number,
  timeStamp: number,
  options: PointerOptions = {},
): MouseEvent {
  const button = options.button ?? 0;
  const buttons = options.buttons ?? (type === "pointerup" ? 0 : 1);
  const event = new MouseEvent(type, {
    bubbles: true,
    button,
    buttons,
    clientX: x,
    clientY: y,
  });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: options.pointerType ?? "pen" },
    pressure: { value: 0.5 },
    tiltX: { value: 0 },
    tiltY: { value: 0 },
    timeStamp: { value: timeStamp },
  });
  return event;
}

function canvasWithSize(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 500,
    bottom: 500,
    width: 500,
    height: 500,
    toJSON: () => ({}),
  });
  Object.assign(canvas, {
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
  });
  return canvas;
}

function draw(canvas: HTMLCanvasElement, coordinates: [number, number][]) {
  const [first, ...rest] = coordinates;
  canvas.dispatchEvent(pointer("pointerdown", first[0], first[1], 0));
  rest.forEach(([x, y], index) => {
    canvas.dispatchEvent(pointer("pointermove", x, y, (index + 1) * 10));
  });
  const last = coordinates[coordinates.length - 1];
  canvas.dispatchEvent(pointer("pointerup", last[0], last[1], coordinates.length * 10));
}

describe("Paper tools", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(fakeContext());
  });

  afterEach(() => {
    clearEraseHolds();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("resumes a page at double zoom and undoes ink and notes in order", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    draw(canvas, [
      [10, 10],
      [30, 30],
    ]);
    const original = paper.toPage();
    paper.setPage(original);
    paper.setZoom(2);
    expect(paper.toPage()).toEqual(original);
    draw(canvas, [
      [200, 200],
      [240, 240],
    ]);
    const resumed = paper.toPage();
    expect(resumed.strokes[0]).toEqual(original.strokes[0]);
    expect(resumed.strokes[1].points[0]).toMatchObject({ x: 100, y: 100, time_us: 10000 });
    paper.updateNotes([{ id: "a", text: "x²", x: 10, y: 15, color: "#fff1a8" }]);
    expect(paper.toPage()).toMatchObject({ format: "folio.page/3", version: 3 });
    paper.setTool("eraser");
    draw(canvas, [
      [200, 200],
      [240, 240],
    ]);
    expect(paper.toPage().strokes).toEqual(original.strokes);
    paper.undo();
    expect(paper.toPage().strokes).toEqual(resumed.strokes);
    paper.undo();
    expect(paper.toPage().notes).toEqual([]);
    paper.undo();
    expect(paper.toPage().strokes).toEqual(original.strokes);
    expect(paper.canUndo()).toBe(false);
    paper.destroy();
  });

  it("preserves pencil and marker styles across notes, reload and partial erasing", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    paper.setTool("highlighter");
    draw(canvas, [
      [20, 50],
      [220, 50],
    ]);
    paper.setTool("pencil");
    draw(canvas, [
      [20, 90],
      [220, 90],
    ]);
    paper.updateNotes([{ id: "a", x: 0, y: 0, text: "check", color: "#fff1a8" }]);
    const saved = paper.toPage();
    expect(saved).toMatchObject({ format: "folio.page/4", version: 4 });
    paper.setPage(saved);
    paper.setTool("eraser");
    draw(canvas, [
      [120, 20],
      [120, 120],
    ]);
    const split = paper.toPage().strokes;
    expect(split.map((item) => item.brush)).toEqual([
      "highlighter",
      "highlighter",
      "pencil",
      "pencil",
    ]);
    for (const piece of split) {
      const baseline = piece.brush === "highlighter" ? 50 : 90;
      expect(piece.points.every((point) => Math.abs(point.y - baseline) < 0.001)).toBe(true);
    }
    for (const brush of ["highlighter", "pencil"] as const) {
      const fragments = split.filter((piece) => piece.brush === brush);
      expect(Math.max(...fragments[0].points.map((point) => point.x))).toBeLessThan(120);
      expect(Math.min(...fragments[1].points.map((point) => point.x))).toBeGreaterThan(120);
    }
    paper.undo();
    expect(paper.toPage()).toEqual(saved);
    paper.destroy();
  });

  it("skips empty trailing strokes when offsetting a reopened clock", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    const saved: Page = {
      format: "folio.page/2",
      version: 2,
      width: 500,
      height: 500,
      strokes: [
        {
          color: "#1b1725",
          points: [
            { x: 1, y: 1, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1_000_000 },
            { x: 2, y: 2, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1_000_100 },
          ],
        },
        { color: "#1b1725", points: [] },
      ],
    };
    paper.setPage(saved);
    draw(canvas, [
      [10, 10],
      [20, 20],
    ]);
    const added = paper.toPage().strokes.at(-1);
    expect(added?.points[0].time_us).toBeGreaterThanOrEqual(1_000_100);
    paper.destroy();
  });

  it("stores the selected colour on the stroke", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    paper.setColor("#dc2626");

    draw(canvas, [
      [10, 10],
      [20, 20],
    ]);

    const page: Page = paper.toPage();
    expect(page.strokes).toHaveLength(1);
    expect(page.strokes[0].color).toBe("#dc2626");
    paper.destroy();
  });

  it("keeps the freehand points while shape mode is off", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);

    draw(canvas, [
      [100, 100],
      [205, 104],
      [198, 202],
      [96, 197],
      [100, 100],
    ]);

    const stroke = paper.toPage().strokes[0];
    expect(stroke.points).toHaveLength(5);
    expect(stroke.points[1]).toMatchObject({ x: 205, y: 104 });
    paper.destroy();
  });

  it("replaces a sketch by a coloured square on pen-up", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    paper.setColor("#2563eb");
    paper.setShapeMode(true);

    draw(canvas, [
      [100, 100],
      [205, 104],
      [198, 202],
      [96, 197],
      [100, 100],
    ]);

    const stroke = paper.toPage().strokes[0];
    expect(stroke.color).toBe("#2563eb");
    expect(stroke.points).toHaveLength(5);
    expect(stroke.points[0].x).toBe(stroke.points[3].x);
    expect(stroke.points[0].y).toBe(stroke.points[1].y);
    const xs = stroke.points.map((point) => point.x);
    const ys = stroke.points.map((point) => point.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(Math.max(...ys) - Math.min(...ys));
    paper.destroy();
  });

  it("assembles a two-stroke arrow in shape mode and undoes it in one step", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    paper.setShapeMode(true);

    draw(canvas, [
      [100, 100],
      [160, 100],
    ]);
    draw(canvas, [
      [138, 75],
      [175, 100],
      [140, 126],
    ]);

    const arrow = paper.toPage().strokes;
    expect(arrow).toHaveLength(1);
    expect(arrow[0].points).toHaveLength(5);
    expect(arrow[0].points[0]).toMatchObject({ x: 100, y: 100 });
    expect(arrow[0].points[1].x).toBeCloseTo(175, 1);

    expect(paper.undo()).toBe(true);
    expect(paper.toPage().strokes).toHaveLength(1);
    expect(paper.toPage().strokes[0].points).toHaveLength(2);
    paper.destroy();
  });

  it("erases only the part under the eraser and undoes the drag as one gesture", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    draw(canvas, [
      [10, 100],
      [90, 100],
      [170, 100],
      [250, 100],
    ]);
    paper.setTool("eraser");

    canvas.dispatchEvent(pointer("pointerdown", 120, 70, 1000));
    canvas.dispatchEvent(pointer("pointermove", 120, 100, 1010));
    canvas.dispatchEvent(pointer("pointermove", 120, 130, 1020));
    canvas.dispatchEvent(pointer("pointerup", 120, 130, 1030, { buttons: 0 }));

    expect(paper.toPage().strokes).toHaveLength(2);
    expect(paper.canUndo()).toBe(true);
    expect(paper.undo()).toBe(true);
    expect(paper.toPage().strokes).toHaveLength(1);
    expect(paper.toPage().strokes[0].points).toHaveLength(4);
    paper.destroy();
  });

  it("erases temporarily while a stylus button is held and keeps the pen tool", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    draw(canvas, [
      [10, 100],
      [90, 100],
      [170, 100],
      [250, 100],
    ]);

    canvas.dispatchEvent(
      pointer("pointerdown", 120, 70, 1000, {
        button: 2,
        buttons: 2,
        pointerType: "mouse",
      }),
    );
    canvas.dispatchEvent(
      pointer("pointermove", 120, 130, 1010, {
        button: 2,
        buttons: 2,
        pointerType: "mouse",
      }),
    );
    canvas.dispatchEvent(
      pointer("pointerup", 120, 130, 1020, {
        button: 2,
        buttons: 0,
        pointerType: "mouse",
      }),
    );

    expect(paper.toPage().strokes).toHaveLength(2);

    draw(canvas, [
      [300, 300],
      [320, 320],
    ]);
    expect(paper.toPage().strokes).toHaveLength(3);
    paper.destroy();
  });

  it("ignores a remapped stylus press echoed by WebKit as a mouse button", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    draw(canvas, [
      [10, 10],
      [100, 100],
    ]);
    const before = paper.toPage();
    paper.setBindings({ "0x14c": "note" });
    paper.stylusButton(332, true);
    canvas.dispatchEvent(
      pointer("pointerdown", 50, 50, 100, { button: 2, buttons: 2, pointerType: "mouse" }),
    );
    canvas.dispatchEvent(
      pointer("pointerup", 50, 50, 101, { button: 2, buttons: 0, pointerType: "mouse" }),
    );
    paper.stylusButton(332, false);
    expect(paper.toPage()).toEqual(before);
    paper.destroy();
  });

  it("erases temporarily while an eraseHold tablet button is down", () => {
    const canvas = canvasWithSize();
    const paper = new Paper(canvas);
    draw(canvas, [
      [10, 100],
      [90, 100],
      [170, 100],
      [250, 100],
    ]);

    setEraseHold(0x14b, true);
    draw(canvas, [
      [120, 70],
      [120, 130],
    ]);
    setEraseHold(0x14b, false);

    expect(paper.toPage().strokes).toHaveLength(2);
  });
});
