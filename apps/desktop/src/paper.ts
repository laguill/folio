import { ERASE_RADIUS, strokeHit, type Tool } from "./erase";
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
import { type Anchor, place } from "./resample";
import { type DrawnShape, recognizeShape, type ShapeKind } from "./shapes";
import { latencyLine, liveLine, strokeLine } from "./watch";

const PEN_WIDTH = 1.5;
/** A sample older than this is not trusted: the pointer values take over. */
const PEN_FRESH_MS = 50;
/** `Point::tilt_x` is in degrees, and the device range covers plus or minus a right angle. */
const TILT_DEGREES = 90;
/** Upper bound on buffered evdev samples, so a stalled pointer cannot grow memory. */
const MAX_PENDING = 64;
/** Undo depth, in gestures. Enough to fix a slip, small enough to stay cheap. */
const HISTORY_LIMIT = 50;
/** Interval between two live watch lines, in milliseconds. */
const WATCH_INTERVAL_MS = 250;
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
  private history: Stroke[][] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private readonly onShape?: (shape: DrawnShape | null) => void,
    private readonly onChange?: () => void,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is unavailable.");
    this.ctx = ctx;
    this.page = newPage(0, 0);
    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(canvas);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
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
    this.draw();
  }

  setColor(color: string): void {
    this.color = color;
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
    const previous = this.history.pop();
    if (!previous) return false;
    this.page.strokes = previous;
    this.live = null;
    this.draw();
    this.onChange?.();
    return true;
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  /** Remembers the current strokes, so the next gesture can be undone. */
  private snapshot(): void {
    this.history.push([...this.page.strokes]);
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  private eraseAt(x: number, y: number): void {
    const kept = this.page.strokes.filter(
      (stroke) => !strokeHit(stroke.points, x, y, ERASE_RADIUS),
    );
    if (kept.length === this.page.strokes.length) return;
    this.page.strokes = kept;
    this.draw();
    this.onChange?.();
  }

  private down = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    if (this.tool === "eraser") {
      this.snapshot();
      this.erasing = true;
      const rect = this.canvas.getBoundingClientRect();
      this.eraseAt(event.clientX - rect.left, event.clientY - rect.top);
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
        this.eraseAt(sample.clientX - rect.left, sample.clientY - rect.top);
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
      this.erasing = false;
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
      return;
    }
    if (!this.live) return;
    const points = this.live;
    let stroke: Stroke = { points, color: this.liveColor };
    if (this.shapeMode) {
      const result = recognizeShape(points, this.shape);
      if (result) stroke = { points: result.points, color: this.liveColor };
      this.onShape?.(result?.kind ?? null);
    }
    this.snapshot();
    this.page.strokes.push(stroke);
    this.live = null;
    this.anchor = null;
    this.pending = [];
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
      pressure: fresh ? fresh.pressure : event.pointerType === "pen" ? event.pressure : 0.5,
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
        pressure: sample.pressure,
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
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(rect.width * ratio));
    this.canvas.height = Math.max(1, Math.round(rect.height * ratio));
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.page.width = rect.width;
    this.page.height = rect.height;
    this.draw();
  }

  private draw(): void {
    this.ctx.clearRect(0, 0, this.page.width, this.page.height);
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
