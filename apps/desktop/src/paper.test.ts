import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Page } from "./folio";
import { Paper } from "./paper";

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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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
});
