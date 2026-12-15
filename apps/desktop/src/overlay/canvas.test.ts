import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnnotationSession } from "../annotation-format";
import { AnnotationCanvas, OVERLAY_DEFAULT_INK } from "./canvas";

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
    fillStyle: "",
    strokeStyle: "",
    lineCap: "butt",
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
}

function pointer(type: string, x: number, y: number, timeStamp: number): MouseEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    button: 0,
    clientX: x,
    clientY: y,
  });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: "pen" },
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
    bottom: 400,
    width: 500,
    height: 400,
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

function session(strokes: AnnotationSession["strokes"]): AnnotationSession {
  return {
    format: "folio.annotations/1",
    version: 1,
    width: 500,
    height: 400,
    strokes,
  };
}

describe("AnnotationCanvas", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(fakeContext());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("draws in the selected colour and keeps the default ink", () => {
    const canvas = canvasWithSize();
    const surface = new AnnotationCanvas(canvas);
    expect(surface.snapshot().strokes).toHaveLength(0);

    surface.setColor("#2563eb");
    draw(canvas, [
      [10, 10],
      [20, 20],
    ]);

    expect(surface.snapshot().strokeCount).toBe(1);
    expect(surface.snapshot().strokes[0].color).toBe("#2563eb");

    const otherElement = canvasWithSize();
    const other = new AnnotationCanvas(otherElement);
    draw(otherElement, [
      [1, 1],
      [2, 2],
    ]);
    expect(other.snapshot().strokes[0].color).toBe(OVERLAY_DEFAULT_INK);
    expect(OVERLAY_DEFAULT_INK).toBe("#dc2626");
    surface.destroy();
    other.destroy();
  });

  it("undoes and redoes strokes", () => {
    const canvas = canvasWithSize();
    const surface = new AnnotationCanvas(canvas);
    draw(canvas, [
      [10, 10],
      [20, 20],
    ]);

    expect(surface.undo()).toBe(true);
    expect(surface.snapshot().strokeCount).toBe(0);
    expect(surface.redo()).toBe(true);
    expect(surface.snapshot().strokeCount).toBe(1);
    surface.destroy();
  });

  it("clears as one undoable action", () => {
    const canvas = canvasWithSize();
    const surface = new AnnotationCanvas(canvas);
    draw(canvas, [
      [10, 10],
      [20, 20],
    ]);
    draw(canvas, [
      [30, 30],
      [40, 40],
    ]);

    expect(surface.clear()).toBe(true);
    expect(surface.snapshot().strokeCount).toBe(0);
    expect(surface.undo()).toBe(true);
    expect(surface.snapshot().strokeCount).toBe(2);
    surface.destroy();
  });

  it("ignores pointer input in click-through mode", () => {
    const canvas = canvasWithSize();
    const surface = new AnnotationCanvas(canvas);
    surface.setMode("click-through");

    draw(canvas, [
      [10, 10],
      [20, 20],
    ]);

    expect(surface.snapshot().strokeCount).toBe(0);
    surface.destroy();
  });

  it("loads a session and starts a fresh history", () => {
    const canvas = canvasWithSize();
    const surface = new AnnotationCanvas(canvas);
    draw(canvas, [
      [1, 1],
      [2, 2],
    ]);

    surface.loadSession(
      session([
        {
          color: "#15803d",
          points: [
            { x: 4, y: 5, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1 },
            { x: 6, y: 7, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 2 },
          ],
        },
      ]),
    );

    expect(surface.snapshot()).toMatchObject({ strokeCount: 1, canUndo: false, canRedo: false });
    expect(surface.toSession()).toMatchObject({ width: 500, height: 400 });
    surface.destroy();
  });

  it("continues timestamps after restoring a session from another process", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    const canvas = canvasWithSize();
    const surface = new AnnotationCanvas(canvas);
    surface.loadSession(
      session([
        {
          color: "#15803d",
          points: [
            { x: 4, y: 5, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1_800_000_000_000_000 },
          ],
        },
      ]),
    );

    draw(canvas, [
      [1, 1],
      [2, 2],
    ]);

    const times = surface
      .toSession()
      .strokes.flatMap((stroke) => stroke.points.map((point) => point.time_us));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times.at(-1)).toBeGreaterThan(1_800_000_000_000_000);
    now.mockRestore();
    surface.destroy();
  });

  it("exports a transparent PNG data URL without painting a background", () => {
    const canvas = canvasWithSize();
    const context = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    const toDataUrl = vi
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockReturnValue("data:image/png;base64,AAAA");
    const surface = new AnnotationCanvas(canvas);
    draw(canvas, [
      [1, 1],
      [2, 2],
    ]);

    expect(surface.toPngDataUrl()).toBe("data:image/png;base64,AAAA");
    expect(toDataUrl).toHaveBeenCalledWith("image/png");
    expect(context.clearRect).toHaveBeenCalled();
    surface.destroy();
  });
});
