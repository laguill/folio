import { newPage, onPenSample, type Page, type PenSample, type Point, type Stroke } from "./folio";

const INK = "#1b1725";
const PEN_WIDTH = 1.5;
/** A sample older than this is not trusted: the pointer values take over. */
const PEN_FRESH_MS = 50;
/** `Point::tilt_x` is in degrees, and the device range covers plus or minus a right angle. */
const TILT_DEGREES = 90;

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
  private unlisten: (() => void) | null = null;
  private destroyed = false;

  constructor(private canvas: HTMLCanvasElement) {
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
    })
      .then((unlisten) => {
        if (this.destroyed) unlisten();
        else this.unlisten = unlisten;
      })
      .catch(() => {});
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
      strokes: this.page.strokes.map((stroke) => ({ points: [...stroke.points] })),
    };
  }

  setPage(page: Page): void {
    this.page = {
      ...page,
      strokes: page.strokes.map((stroke) => ({ points: [...stroke.points] })),
    };
    this.draw();
  }

  private down = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.live = [this.sample(event)];
    this.dot(this.live[0]);
  };

  private move = (event: PointerEvent) => {
    if (!this.live) return;
    for (const sample of event.getCoalescedEvents?.() ?? [event]) {
      const point = this.sample(sample);
      const previous = this.live[this.live.length - 1];
      this.live.push(point);
      this.segment(previous, point);
    }
  };

  private up = (event: PointerEvent) => {
    if (!this.live) return;
    this.page.strokes.push({ points: this.live });
    this.live = null;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.draw();
  };

  private sample(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    const fresh =
      this.pen && performance.now() - this.pen.received < PEN_FRESH_MS ? this.pen.sample : null;
    const pen = event.pointerType === "pen" ? fresh : null;
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      pressure: event.pointerType === "pen" ? (pen?.pressure ?? event.pressure) : 0.5,
      tilt_x: pen ? pen.tilt_x * TILT_DEGREES : (event.tiltX ?? 0),
      tilt_y: pen ? pen.tilt_y * TILT_DEGREES : (event.tiltY ?? 0),
      time_us: Math.round(event.timeStamp * 1000),
    };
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
    if (this.live) this.stroke({ points: this.live });
  }

  private stroke(stroke: Stroke): void {
    if (stroke.points.length === 0) return;
    this.dot(stroke.points[0]);
    for (let index = 1; index < stroke.points.length; index += 1) {
      this.segment(stroke.points[index - 1], stroke.points[index]);
    }
  }

  private dot(point: Point): void {
    this.ctx.fillStyle = INK;
    this.ctx.beginPath();
    this.ctx.arc(point.x, point.y, this.width(point) / 2, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private segment(from: Point, to: Point): void {
    this.ctx.strokeStyle = INK;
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
