import { type ErasePoint, eraseStrokes, type Tool } from "./erase";
import {
  DEFAULT_INK,
  newPage,
  onPenSample,
  type Page,
  type PenSample,
  type Point,
  type StickyNote,
  type Stroke,
  savePage,
  watch,
  watchEnabled,
} from "./folio";
import { applyGesture, emptyPage, HISTORY_LIMIT, type PageState } from "./page-ops";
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
import { actionForButton, isEraseHeld, type TabletBindings } from "./tablet-buttons";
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
  private unpainted: number[] = [];
  private frame: number | null = null;
  private unlisten: (() => void) | null = null;
  private destroyed = false;
  private color = DEFAULT_INK;
  private liveColor = DEFAULT_INK;
  private liveBrush: Stroke["brush"];
  private marker: CanvasRenderingContext2D | null = null;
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
  private zoom = 1;
  private history: (StickyNote[] | null)[] = [];
  private timeOffset = 0;
  private shell: HTMLElement | null;
  private bindings?: TabletBindings;
  private stylusDown = new Set<number>();
  private pressure: PressureSettings = DEFAULT_PRESSURE_SETTINGS;

  constructor(
    private canvas: HTMLCanvasElement,
    private readonly onShape?: (shape: DrawnShape | null) => void,
    private readonly onChange?: () => void,
    private readonly onZoom?: (zoom: number) => void,
    private readonly onNotes?: (notes: StickyNote[]) => void,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) throw new Error("Canvas 2D is unavailable.");
    this.ctx = ctx;
    this.page = newPage(0, 0);
    this.observer = new ResizeObserver(() => this.fit());
    this.shell = canvas.closest<HTMLElement>(".paper-shell") ?? canvas.parentElement;
    this.observer.observe(this.shell ?? canvas);
    this.shell?.addEventListener("wheel", this.wheel, { passive: false });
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
    this.marker?.canvas.remove();
    this.destroyed = true;
    this.unlisten?.();
    this.unlisten = null;
    this.observer.disconnect();
    this.shell?.removeEventListener("wheel", this.wheel);
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    this.canvas.removeEventListener("contextmenu", this.contextmenu);
  }

  busy() {
    return !!this.live || !!this.erasing;
  }

  fitPage() {
    if (!this.shell || this.busy()) return;
    this.setZoom(
      Math.min(
        this.shell.clientWidth / this.page.width,
        this.shell.clientHeight / this.page.height,
      ),
    );
    this.shell.scrollTo(0, 0);
  }

  toPage(): Page {
    return {
      ...this.page,
      strokes: this.page.strokes.map((stroke) => ({
        ...stroke,
        points: [...stroke.points],
      })),
    };
  }

  setPage(page: Page): void {
    this.page = {
      ...page,
      strokes: page.strokes.map((stroke) => ({
        ...stroke,
        points: [...stroke.points],
        color: stroke.color || DEFAULT_INK,
      })),
    };
    this.ops = { strokes: this.page.strokes, past: [] };
    this.history = [];
    this.timeOffset = 0;
    this.onNotes?.(page.notes ?? []);
    this.renderSheet();
  }

  updateNotes(notes: StickyNote[], checkpoint = true) {
    if (checkpoint) this.remember(this.page.notes ?? []);
    if (this.page.version < 3) {
      this.page.format = "folio.page/3";
      this.page.version = 3;
    }
    this.page.notes = notes;
    this.onNotes?.(notes);
    this.onChange?.();
  }

  private remember(notes: StickyNote[] | null) {
    this.history.push(notes);
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  private wheel = (event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    this.setZoom(
      this.zoom * Math.exp(-event.deltaY * (event.deltaMode ? 0.06 : 0.002)),
      event.clientX,
      event.clientY,
    );
  };

  setZoom(value: number, x?: number, y?: number) {
    if (this.live || this.erasing) return;
    const zoom = Math.max(0.25, Math.min(4, Math.round(value * 100) / 100));
    if (zoom === this.zoom) return;
    const shell = this.shell;
    const before = this.canvas.getBoundingClientRect();
    const view = shell?.getBoundingClientRect() ?? before;
    const cx = x ?? view.left + view.width / 2;
    const cy = y ?? view.top + view.height / 2;
    const factor = zoom / this.zoom;
    this.zoom = zoom;
    this.renderSheet();
    if (shell) {
      const after = this.canvas.getBoundingClientRect();
      shell.scrollLeft += after.left + (cx - before.left) * factor - cx;
      shell.scrollTop += after.top + (cy - before.top) * factor - cy;
    }
    this.onZoom?.(zoom);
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

  setBindings(bindings: TabletBindings) {
    this.bindings = bindings;
  }

  stylusButton(code: number, pressed: boolean) {
    if (pressed) this.stylusDown.add(code);
    else this.stylusDown.delete(code);
  }

  clearStylusButtons() {
    this.stylusDown.clear();
  }

  /** Restores the strokes as they were before the last gesture, and says whether it did. */
  undo(): boolean {
    if (this.live || this.erasing) return false;
    const notes = this.history.pop();
    if (notes) {
      this.updateNotes(notes, false);
      return true;
    }
    if (notes === undefined) return false;
    const next = applyGesture(this.ops, { kind: "undo" });
    if (next === this.ops) return false;
    this.commit(next);
    return true;
  }

  canUndo(): boolean {
    return this.history.length > 0;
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
    return {
      x: (event.clientX - rect.left) / this.zoom,
      y: (event.clientY - rect.top) / this.zoom,
    };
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
    if (this.live || this.erasing) return;
    // WebKit can echo an evdev stylus button as a right/middle mouse press.
    // The hardware action wins; a side click alone must never deposit a dot.
    const side = (event.buttons & 6) !== 0 || event.button === 1 || event.button === 2;
    const code = event.button === 1 || (event.buttons & 4) !== 0 ? 0x14c : 0x14b;
    const mapped =
      this.stylusDown.size > 0 ||
      (this.bindings &&
        actionForButton(this.bindings, code) !== "eraseHold" &&
        (event.pointerType === "pen" || this.pen?.sample.stylus_button));
    if (side && mapped && !isEraseHeld() && !(event.buttons & 1)) return;
    const erase =
      this.tool === "eraser" || (wantsEraser(event) && !(side && mapped)) || isEraseHeld();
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
    this.liveBrush = this.tool === "pencil" || this.tool === "highlighter" ? this.tool : undefined;
    if (this.liveBrush === "highlighter") this.startMarker();
    this.watchedAt = 0;
    this.latencies = [];
    this.unpainted = [];
    const first = this.sample(event);
    this.live.push(first);
    this.dot(first, this.liveColor, this.liveBrush, this.marker ?? this.ctx);
    this.mark(first);
    if (this.watching) watch(`start pointer=${event.pointerType}`);
  };

  private move = (event: PointerEvent) => {
    if (this.erasing) {
      const rect = this.canvas.getBoundingClientRect();
      for (const sample of event.getCoalescedEvents?.() ?? [event]) {
        this.addErasePoint({
          x: (sample.clientX - rect.left) / this.zoom,
          y: (sample.clientY - rect.top) / this.zoom,
        });
      }
      return;
    }
    if (!this.live) return;
    for (const sample of event.getCoalescedEvents?.() ?? [event]) {
      const point = this.sample(sample);
      const previous = this.live[this.live.length - 1];
      this.live.push(point);
      this.segment(previous, point, this.liveColor, this.liveBrush, this.marker ?? this.ctx);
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
        if (next !== base) {
          this.remember(null);
          this.commit(next);
        } else {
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
    // A reopened page can have a later clock than this WebView session.
    let last = 0;
    for (let index = this.ops.strokes.length - 1; index >= 0; index -= 1) {
      const trailing = this.ops.strokes[index].points.at(-1);
      if (trailing) {
        last = trailing.time_us;
        break;
      }
    }
    this.timeOffset = Math.max(this.timeOffset, last - points[0].time_us);
    if (this.timeOffset) {
      for (const point of points) point.time_us += this.timeOffset;
    }
    let stroke: Stroke = { points, color: this.liveColor };
    let grouped: ArrowGroup | null = null;
    if (!this.liveBrush && this.shapeMode && (this.shape === "auto" || this.shape === "arrow")) {
      const recent = this.ops.strokes.slice(-2);
      const previous = recent
        .slice(recent.map((item) => !!item.brush).lastIndexOf(true) + 1)
        .map((item) => item.points);
      grouped = recognizeArrowGroup(previous, points);
    }
    if (grouped) {
      stroke = { points: grouped.points, color: this.liveColor };
      this.onShape?.("arrow");
    } else if (!this.liveBrush && this.shapeMode) {
      const result = recognizeShape(points, this.shape);
      if (result) stroke = { points: result.points, color: this.liveColor };
      this.onShape?.(result?.kind ?? null);
    }
    if (this.liveBrush) {
      stroke.brush = this.liveBrush;
      this.page.format = "folio.page/4";
      this.page.version = 4;
    }
    this.marker?.canvas.remove();
    this.marker = null;
    this.live = null;
    this.anchor = null;
    this.pending = [];
    this.ops = grouped
      ? applyGesture(this.ops, { kind: "compose", consume: grouped.consumed, stroke })
      : applyGesture(this.ops, { kind: "draw", stroke });
    this.page.strokes = this.ops.strokes;
    this.remember(null);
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
    this.unpainted.push(point.time_us);
    this.frame ??= requestAnimationFrame(this.measure);
  }

  private measure = (frameTime: number): void => {
    this.frame = null;
    const points = this.unpainted;
    this.unpainted = [];
    for (const time of points) {
      this.latencies.push(Math.max(0, frameTime - time / 1000));
    }
  };

  private sample(event: PointerEvent): Point {
    const fresh =
      this.pen && performance.now() - this.pen.received < PEN_FRESH_MS ? this.pen.sample : null;
    const point: Point = {
      ...this.pointOf(event),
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
      this.segment(last, intermediate, this.liveColor, this.liveBrush, this.marker ?? this.ctx);
      last = intermediate;
    });
  }

  private fit(): void {
    const parent = this.shell;
    const viewport = {
      width: parent?.offsetWidth ?? this.canvas.clientWidth,
      height: parent?.offsetHeight ?? this.canvas.clientHeight,
    };
    const dimensions = pageDimensions(this.pageSize, viewport);
    if (this.pageSize === "infinite" && (this.page.strokes.length || this.page.notes?.length)) {
      dimensions.width = Math.max(dimensions.width, this.page.width);
      dimensions.height = Math.max(dimensions.height, this.page.height);
    }
    this.page.width = dimensions.width;
    this.page.height = dimensions.height;
    this.renderSheet();
  }

  private renderSheet() {
    const { width, height } = this.page;
    this.canvas.style.width = `${width * this.zoom}px`;
    this.canvas.style.height = `${height * this.zoom}px`;
    const ratio = Math.min(
      (window.devicePixelRatio || 1) * this.zoom,
      Math.sqrt(16777216 / (width * height)),
      8192 / Math.max(width, height),
    );
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
    this.ctx.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.draw();
    if (this.marker && this.live && this.liveBrush === "highlighter") {
      const marker = this.marker;
      marker.canvas.width = this.canvas.width;
      marker.canvas.height = this.canvas.height;
      marker.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
      marker.clearRect(0, 0, width, height);
      let previous = this.live[0];
      this.dot(previous, this.liveColor, "highlighter", marker);
      for (const point of this.live.slice(1)) {
        this.segment(previous, point, this.liveColor, "highlighter", marker);
        previous = point;
      }
    }
  }

  private draw(): void {
    paintPaper(this.ctx, this.page.width, this.page.height, this.paper);
    for (const stroke of this.page.strokes) this.stroke(stroke);
    if (this.live && !this.marker)
      this.stroke({ points: this.live, color: this.liveColor, brush: this.liveBrush });
  }

  // Apply opacity to the whole preview so overlapping samples do not darken it.
  private startMarker() {
    const layer = document.createElement("canvas");
    layer.width = this.canvas.width;
    layer.height = this.canvas.height;
    layer.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0.35";
    const ctx = layer.getContext("2d");
    if (!ctx || !this.canvas.parentElement) return;
    ctx.setTransform(
      this.canvas.width / this.page.width,
      0,
      0,
      this.canvas.height / this.page.height,
      0,
      0,
    );
    this.canvas.after(layer);
    this.marker = ctx;
  }

  private stroke(stroke: Stroke): void {
    if (stroke.points.length === 0) return;
    const color = stroke.color || DEFAULT_INK;
    if (stroke.brush === "highlighter") {
      const ctx = this.ctx;
      const first = stroke.points[0];
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = color;
      ctx.lineWidth = 18;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (const point of stroke.points) ctx.lineTo(point.x, point.y);
      ctx.stroke();
      ctx.restore();
      return;
    }
    this.dot(stroke.points[0], color, stroke.brush, this.ctx);
    for (let index = 1; index < stroke.points.length; index += 1) {
      this.segment(stroke.points[index - 1], stroke.points[index], color, stroke.brush, this.ctx);
    }
  }

  private dot(
    point: Point,
    color: string,
    brush: Stroke["brush"],
    ctx: CanvasRenderingContext2D,
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, this.width(point, point, brush) / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  private segment(
    from: Point,
    to: Point,
    color: string,
    brush: Stroke["brush"],
    ctx: CanvasRenderingContext2D,
  ): void {
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = this.width(from, to, brush);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  private width(from: Point, to: Point, brush: Stroke["brush"]): number {
    if (brush === "highlighter") return 18;
    if (brush === "pencil") return 0.6 + 1.8 * ((from.pressure + to.pressure) / 2);
    return PEN_WIDTH * (1 + 3 * ((from.pressure + to.pressure) / 2));
  }
}
