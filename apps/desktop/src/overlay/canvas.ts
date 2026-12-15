import type { AnnotationSession } from "../annotation-format";
import type { Point, Stroke } from "../folio";
import type { OverlayMode } from "./bridge";
import { AnnotationHistory, type HistorySnapshot } from "./history";

export const OVERLAY_DEFAULT_INK = "#dc2626";

const PEN_WIDTH = 1.5;
const PRESSURE_WIDTH = 3;

/**
 * Imperative transparent ink surface for the overlay window.
 *
 * Pointer samples stay in this class; React receives only history snapshots for
 * toolbar state. The canvas is cleared rather than filled, so PNG exports keep
 * their alpha channel.
 */
export class AnnotationCanvas {
  private ctx: CanvasRenderingContext2D;
  private history = new AnnotationHistory();
  private live: Point[] | null = null;
  private observer: ResizeObserver;
  private color = OVERLAY_DEFAULT_INK;
  private liveColor = OVERLAY_DEFAULT_INK;
  private lastTimeUs = 0;
  private mode: OverlayMode = "drawing";
  private ratio = 1;
  private cssWidth = 1;
  private cssHeight = 1;
  private destroyed = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private readonly onChange?: (snapshot: HistorySnapshot) => void,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is unavailable.");
    this.ctx = ctx;
    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(canvas);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    this.fit();
  }

  destroy(): void {
    this.destroyed = true;
    this.observer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
  }

  snapshot(): HistorySnapshot {
    return this.history.snapshot();
  }

  setColor(color: string): void {
    this.color = color;
  }

  setMode(mode: OverlayMode): void {
    this.mode = mode;
    if (mode !== "drawing" && this.live) {
      this.live = null;
      this.draw();
    }
  }

  loadSession(session: AnnotationSession): void {
    this.history.replace(session.strokes);
    this.lastTimeUs = 0;
    for (const stroke of session.strokes) {
      for (const point of stroke.points) {
        this.lastTimeUs = Math.max(this.lastTimeUs, point.time_us);
      }
    }
    this.live = null;
    this.draw();
    this.notify();
  }

  toSession(): AnnotationSession {
    return this.history.toSession(this.cssWidth, this.cssHeight);
  }

  undo(): boolean {
    const changed = this.history.undo();
    if (changed) {
      this.draw();
      this.notify();
    }
    return changed;
  }

  redo(): boolean {
    const changed = this.history.redo();
    if (changed) {
      this.draw();
      this.notify();
    }
    return changed;
  }

  clear(): boolean {
    const changed = this.history.clear();
    if (changed) {
      this.draw();
      this.notify();
    }
    return changed;
  }

  /** Renders the annotation layer to a PNG data URL with a transparent background. */
  toPngDataUrl(): string {
    const output = document.createElement("canvas");
    output.width = Math.max(1, Math.round(this.cssWidth * this.ratio));
    output.height = Math.max(1, Math.round(this.cssHeight * this.ratio));
    const ctx = output.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is unavailable.");
    this.paint(ctx, this.ratio, false);
    return output.toDataURL("image/png");
  }

  private down = (event: PointerEvent) => {
    if (this.mode !== "drawing") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.live = [];
    this.liveColor = this.color;
    const first = this.sample(event);
    this.live.push(first);
    this.draw();
  };

  private move = (event: PointerEvent) => {
    if (!this.live || this.mode !== "drawing") return;
    for (const sample of event.getCoalescedEvents?.() ?? [event]) {
      this.live.push(this.sample(sample));
    }
    this.draw();
  };

  private up = (event: PointerEvent) => {
    if (!this.live) return;
    const stroke: Stroke = { points: this.live, color: this.liveColor };
    this.live = null;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    if (stroke.points.length > 0) this.history.addStroke(stroke);
    this.draw();
    this.notify();
  };

  private sample(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    // Restored sessions come from an earlier process. A wall clock plus a
    // monotonic guard keeps new samples after the restored ones.
    this.lastTimeUs = Math.max(Date.now() * 1000, this.lastTimeUs + 1);
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      pressure: event.pointerType === "pen" ? event.pressure : 0.5,
      tilt_x: event.tiltX ?? 0,
      tilt_y: event.tiltY ?? 0,
      time_us: this.lastTimeUs,
    };
  }

  private fit(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.ratio = window.devicePixelRatio || 1;
    this.cssWidth = Math.max(1, rect.width);
    this.cssHeight = Math.max(1, rect.height);
    this.canvas.width = Math.max(1, Math.round(this.cssWidth * this.ratio));
    this.canvas.height = Math.max(1, Math.round(this.cssHeight * this.ratio));
    this.draw();
  }

  private draw(): void {
    this.paint(this.ctx, this.ratio, true);
  }

  private paint(ctx: CanvasRenderingContext2D, ratio: number, includeLive: boolean): void {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);
    for (const stroke of this.history.view()) this.stroke(ctx, stroke);
    if (includeLive && this.live) {
      this.stroke(ctx, { points: this.live, color: this.liveColor });
    }
  }

  private stroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
    if (stroke.points.length === 0) return;
    this.dot(ctx, stroke.points[0], stroke.color);
    for (let index = 1; index < stroke.points.length; index += 1) {
      this.segment(ctx, stroke.points[index - 1], stroke.points[index], stroke.color);
    }
  }

  private dot(ctx: CanvasRenderingContext2D, point: Point, color: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, this.strokeWidth(point) / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  private segment(ctx: CanvasRenderingContext2D, from: Point, to: Point, color: string): void {
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = this.strokeWidth(from, to);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  private strokeWidth(from: Point, to = from): number {
    return PEN_WIDTH * (1 + PRESSURE_WIDTH * ((from.pressure + to.pressure) / 2));
  }

  private notify(): void {
    if (!this.destroyed) this.onChange?.(this.history.snapshot());
  }
}
