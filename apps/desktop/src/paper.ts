import { type ErasePoint, eraseStrokes, type Tool } from "./erase";
import {
  DEFAULT_INK,
  newPage,
  onPenSample,
  type Page,
  type PenSample,
  type Point,
  type Stroke,
  savePage,
  watch,
  watchEnabled,
} from "./folio";
import { applyGesture, emptyPage, type PageState } from "./page-ops";
import { type PageSize, pageDimensions } from "./page-size";
import { DEFAULT_PAPER, type PaperStyle, paintPaper } from "./paper-theme";
import { DEFAULT_PRESSURE_SETTINGS, mapPressure, type PressureSettings } from "./pressure";
import { type Anchor, place } from "./resample";
import {
  type ArrowGroup,
  type DrawnShape,
  recognizeArrowGroup,
  recognizeShape,
  type ShapeKind,
} from "./shapes";
import { latencyLine, liveLine, strokeLine } from "./watch";

const PEN_WIDTH = 1.5;
/** A sample older than this is not trusted: the pointer values take over. */
const PEN_FRESH_MS = 50;
/** `Point::tilt_x` is in degrees, and the device range covers plus or minus a right angle. */
const TILT_DEGREES = 90;
/** Upper bound on buffered evdev samples, so a stalled pointer cannot grow memory. */
const MAX_PENDING = 64;
/** Pointer button bits (right, middle, pen eraser) that temporarily switch to the eraser. */
const ERASE_BUTTON_MASK = 2 | 4 | 32;
/** Interval between two live watch lines, in milliseconds. */
const WATCH_INTERVAL_MS = 250;

function wantsEraser(event: PointerEvent): boolean {
  return (
    (event.buttons & ERASE_BUTTON_MASK) !== 0 ||
    event.button === 1 ||
    event.button === 2 ||
    event.button === 5
  );
}
/**
 * Imperative ink surface. Owns the canvas, the committed strokes and the stroke
 * in progress, so pointer samples never cross React state. React reads a
 * snapshot on save and hands a loaded page back with `setPage`.
 */
export class Paper {
  private ctx: CanvasRenderingContext2D;
  private page: Page;
  private live: Point[] | null = null;
  private observer: ResizeObserver;
  private pen: { sample: PenSample; received: number } | null = null;
  private anchor: Anchor | null = null;
  private pending: PenSample[] = [];
  private watching = false;
  private watchedAt = 0;
  private latencies: number[] = [];
  private unpainted: Point[] = [];
  private frame: number | null = null;
  private unlisten: (() => void) | null = null;
  private destroyed = false;
  private color = DEFAULT_INK;
  private liveColor = DEFAULT_INK;
  private shapeMode = false;
  private shape: ShapeKind = "auto";
  private folder: string | null = null;
  private tool: Tool = "pen";
  private erasing = false;
  private eraseBase: PageState | null = null;
  private erasePath: ErasePoint[] = [];
  private eraseLast: ErasePoint | null = null;
  private eraseWorking: Stroke[] = [];
  private ops: PageState = emptyPage();
  private paper: PaperStyle = DEFAULT_PAPER;
  private pageSize: PageSize = "infinite";
  private pressure: PressureSettings = DEFAULT_PRESSURE_SETTINGS;

  constructor(
    private canvas: HTMLCanvasElement,
    private readonly onShape?: (shape: DrawnShape | null) => void,
    private readonly onChange?: () => void,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) throw new Error("Canvas 2D is unavailable.");
    this.ctx = ctx;
    this.page = newPage(0, 0);
    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(canvas.parentElement ?? canvas);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    canvas.addEventListener("contextmenu", this.contextmenu);
    void onPenSample((sample) => {
      this.pen = { sample, received: performance.now() };
      if (this.live && this.pending.length < MAX_PENDING) this.pending.push(sample);
    })
      .then((unlisten) => {
        if (this.destroyed) unlisten();
        else this.unlisten = unlisten;
      })
      .catch(() => {});
    void watchEnabled().then((enabled) => {
      this.watching = enabled;
    });
    this.fit();
  }

  destroy(): void {
    this.destroyed = true;
    this.unlisten?.();
    this.unlisten = null;
    this.observer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    this.canvas.removeEventListener("contextmenu", this.contextmenu);
  }

  toPage(): Page {
    return {
      ...this.page,
      strokes: this.page.strokes.map((stroke) => ({
        points: [...stroke.points],
        color: stroke.color,
      })),
    };
  }

  setPage(page: Page): void {
    this.page = {
      ...page,
      strokes: page.strokes.map((stroke) => ({
        points: [...stroke.points],
        color: stroke.color || DEFAULT_INK,
      })),
    };
    this.ops = emptyPage();
    this.draw();
  }

  setColor(color: string): void {
    this.color = color;
  }

  setPaperStyle(style: PaperStyle): void {
    this.paper = style;
    this.draw();
  }

  /** Chooses the page size; A4 and A5 are fixed sheets, infinite fills the shell. */
  setPageSize(size: PageSize): void {
    this.pageSize = size;
    this.fit();
  }

  /** Applies the activation threshold and response curve to new pen samples. */
  setPressureSettings(settings: PressureSettings): void {
    this.pressure = settings;
  }

  setShapeMode(enabled: boolean): void {
    this.shapeMode = enabled;
  }

  setShape(shape: ShapeKind): void {
    this.shape = shape;
  }

  setFolder(folder: string | null): void {
    this.folder = folder;
  }

  setTool(tool: Tool): void {
    this.tool = tool;
  }

  /** Restores the strokes as they were before the last gesture, and says whether it did. */
  undo(): boolean {
    const next = applyGesture(this.ops, { kind: "undo" });
    if (next === this.ops) return false;
    this.commit(next);
    return true;
  }

  canUndo(): boolean {
    return this.ops.past.length > 0;
  }

  /** Adopts a new page state and repaints. */
  private commit(next: PageState): void {
    this.ops = next;
    this.page.strokes = next.strokes;
    this.live = null;
    this.draw();
    this.onChange?.();
  }

  private pointOf(event: PointerEvent): ErasePoint {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private penButtonHeld(): boolean {
    return (
      this.pen !== null &&
      performance.now() - this.pen.received < PEN_FRESH_MS &&
      this.pen.sample.stylus_button === true
    );
  }

  private beginErase(event: PointerEvent): void {
    const point = this.pointOf(event);
    this.erasing = true;
    this.eraseBase = this.ops;
    this.erasePath = [point];
    this.eraseLast = point;
    this.eraseWorking = this.ops.strokes;
    this.applyEraseSegment([point]);
  }

  private addErasePoint(point: ErasePoint): void {
    const previous = this.eraseLast;
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 0.01) return;
    this.erasePath.push(point);
    this.eraseLast = point;
    this.applyEraseSegment(previous ? [previous, point] : [point]);
  }

  private applyEraseSegment(segment: ErasePoint[]): void {
    const next = eraseStrokes(this.eraseWorking, segment);
    if (next === this.eraseWorking) return;
    this.eraseWorking = next;
    this.page.strokes = next;
    this.draw();
  }

  private contextmenu = (event: Event) => {
    event.preventDefault();
  };

  private down = (event: PointerEvent) => {
    const erase = this.tool === "eraser" || wantsEraser(event) || this.penButtonHeld();
    if (event.pointerType === "mouse" && event.button !== 0 && !erase) return;
    this.canvas.setPointerCapture(event.pointerId);
    if (erase) {
      this.beginErase(event);
      return;
    }
    this.pending = [];
    this.anchor = null;
    this.live = [];
    this.liveColor = this.color;
    this.watchedAt = 0;
    this.latencies = [];
    this.unpainted = [];
    const first = this.sample(event);
    this.live.push(first);
    this.dot(first, this.liveColor);
    this.mark(first);
    if (this.watching) watch(`start pointer=${event.pointerType}`);
  };

  private move = (event: PointerEvent) => {
    if (this.erasing) {
      const rect = this.canvas.getBoundingClientRect();
      for (const sample of event.getCoalescedEvents?.() ?? [event]) {
        this.addErasePoint({
          x: sample.clientX - rect.left,
          y: sample.clientY - rect.top,
        });
      }
      return;
    }
    if (!this.live) return;
    for (const sample of event.getCoalescedEvents?.() ?? [event]) {
      const point = this.sample(sample);
      const previous = this.live[this.live.length - 1];
      this.live.push(point);
      this.segment(previous, point, this.liveColor);
      this.mark(point);
    }
    if (this.watching) {
      const now = performance.now();
      if (now - this.watchedAt > WATCH_INTERVAL_MS) {
        this.watchedAt = now;
        watch(liveLine(this.live));
      }
    }
  };

  private up = (event: PointerEvent) => {
    if (this.erasing) {
      if (event.type !== "pointercancel") this.addErasePoint(this.pointOf(event));
      this.erasing = false;
      const base = this.eraseBase;
      const path = this.erasePath;
      this.eraseBase = null;
      this.erasePath = [];
      this.eraseLast = null;
      this.eraseWorking = [];
      if (base) {
        const next = applyGesture(base, { kind: "erase", path });
        if (next !== base) this.commit(next);
        else {
          this.page.strokes = base.strokes;
          this.draw();
        }
      }
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
      return;
    }
    if (!this.live) return;
    const points = this.live;
    let stroke: Stroke = { points, color: this.liveColor };
    let grouped: ArrowGroup | null = null;
    if (this.shapeMode && (this.shape === "auto" || this.shape === "arrow")) {
      const previous = this.ops.strokes.slice(-2).map((item) => item.points);
      grouped = recognizeArrowGroup(previous, points);
    }
    if (grouped) {
      stroke = { points: grouped.points, color: this.liveColor };
      this.onShape?.("arrow");
    } else if (this.shapeMode) {
      const result = recognizeShape(points, this.shape);
      if (result) stroke = { points: result.points, color: this.liveColor };
      this.onShape?.(result?.kind ?? null);
    }
    this.live = null;
    this.anchor = null;
    this.pending = [];
    this.ops = grouped
      ? applyGesture(this.ops, { kind: "compose", consume: grouped.consumed, stroke })
      : applyGesture(this.ops, { kind: "draw", stroke });
    this.page.strokes = this.ops.strokes;
    this.onChange?.();
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.draw();
    if (this.watching) {
      watch(`${strokeLine(points)} ${latencyLine(this.latencies)}`);
      void savePage(this.toPage(), this.folder)
        .then((path) => watch(`saved ${path}`))
        .catch((error: unknown) => watch(`save failed ${String(error)}`));
    }
  };

  /**
   * Remembers a point until the frame that presents it is known, so the app-side latency can
   * be reported. The pointer timestamp and `requestAnimationFrame` share the same high
   * resolution clock, so the difference is the wait from the event to the frame start. The
   * compositor's own delay and the panel are not included; `docs/perf.md` says so.
   */
  private mark(point: Point): void {
    if (!this.watching) return;
    this.unpainted.push(point);
    this.frame ??= requestAnimationFrame(this.measure);
  }

  private measure = (frameTime: number): void => {
    this.frame = null;
    const points = this.unpainted;
    this.unpainted = [];
    for (const point of points) {
      this.latencies.push(Math.max(0, frameTime - point.time_us / 1000));
    }
  };

  private sample(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    const fresh =
      this.pen && performance.now() - this.pen.received < PEN_FRESH_MS ? this.pen.sample : null;
    const point: Point = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      // WebKitGTK reports the reference stylus as a mouse, so the pointer type cannot gate the
      // evdev values. A fresh sample wins; a mouse without a tablet keeps the neutral width.
      pressure: fresh
        ? mapPressure(fresh.pressure, this.pressure)
        : event.pointerType === "pen"
          ? mapPressure(event.pressure, this.pressure)
          : 0.5,
      tilt_x: fresh ? fresh.tilt_x * TILT_DEGREES : (event.tiltX ?? 0),
      tilt_y: fresh ? fresh.tilt_y * TILT_DEGREES : (event.tiltY ?? 0),
      time_us: Math.round(event.timeStamp * 1000),
    };
    this.fill(point, fresh);
    return point;
  }

  /**
   * Turns the evdev samples buffered since the previous pointer point into intermediate
   * points, so the line follows the tablet rate instead of the pointer rate. Each sample is
   * placed with `place`, which recovers the compositor mapping from the interval itself.
   */
  private fill(point: Point, pen: PenSample | null): void {
    const before = this.anchor;
    this.anchor = pen ? { rawX: pen.x, rawY: pen.y, x: point.x, y: point.y } : null;
    const pending = this.pending;
    this.pending = [];
    const live = this.live;
    if (!live || live.length === 0 || !before || !pen || pending.length === 0) return;

    const end: Anchor = { rawX: pen.x, rawY: pen.y, x: point.x, y: point.y };
    const previous = live[live.length - 1];
    const span = Math.max(0, point.time_us - previous.time_us);
    let last = previous;
    pending.forEach((sample, index) => {
      const placed = place(sample, before, end);
      const intermediate: Point = {
        x: placed.x,
        y: placed.y,
        pressure: mapPressure(sample.pressure, this.pressure),
        tilt_x: sample.tilt_x * TILT_DEGREES,
        tilt_y: sample.tilt_y * TILT_DEGREES,
        time_us: previous.time_us + Math.round((span * (index + 1)) / (pending.length + 1)),
      };
      live.push(intermediate);
      this.segment(last, intermediate, this.liveColor);
      last = intermediate;
    });
  }

  private fit(): void {
    const parent = this.canvas.parentElement;
    const viewport = {
      width: parent?.clientWidth ?? this.canvas.clientWidth,
      height: parent?.clientHeight ?? this.canvas.clientHeight,
    };
    const dimensions = pageDimensions(this.pageSize, viewport);
    this.canvas.style.width = `${dimensions.width}px`;
    this.canvas.style.height = `${dimensions.height}px`;
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(dimensions.width * ratio));
    this.canvas.height = Math.max(1, Math.round(dimensions.height * ratio));
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.page.width = dimensions.width;
    this.page.height = dimensions.height;
    this.draw();
  }

  private draw(): void {
    paintPaper(this.ctx, this.page.width, this.page.height, this.paper);
    for (const stroke of this.page.strokes) this.stroke(stroke);
    if (this.live) this.stroke({ points: this.live, color: this.liveColor });
  }

  private stroke(stroke: Stroke): void {
    if (stroke.points.length === 0) return;
    const color = stroke.color || DEFAULT_INK;
    this.dot(stroke.points[0], color);
    for (let index = 1; index < stroke.points.length; index += 1) {
      this.segment(stroke.points[index - 1], stroke.points[index], color);
    }
  }

  private dot(point: Point, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(point.x, point.y, this.width(point) / 2, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private segment(from: Point, to: Point, color: string): void {
    this.ctx.strokeStyle = color;
    this.ctx.lineCap = "round";
    this.ctx.lineWidth = this.width(from, to);
    this.ctx.beginPath();
    this.ctx.moveTo(from.x, from.y);
    this.ctx.lineTo(to.x, to.y);
    this.ctx.stroke();
  }

  private width(from: Point, to = from): number {
    return PEN_WIDTH * (1 + 3 * ((from.pressure + to.pressure) / 2));
  }
}
