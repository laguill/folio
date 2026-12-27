import type { Point, Stroke } from "./folio";

/** Tool that is active on the page. */
export type Tool = "pen" | "eraser" | "highlighter" | "pencil";

/** A point of the eraser tip trail, in page pixels. */
export type ErasePoint = { x: number; y: number };

/** Default radius, in page pixels, within which the eraser removes ink. */
export const ERASE_RADIUS = 12;

/** Small tolerance for interval arithmetic on segment parameters. */
const EPSILON = 1e-7;
/** Approximate spacing of the disks that cover the eraser trail. */
const PROBE_DIVISOR = 3;

/**
 * True when any segment of the stroke passes within `radius` of the point.
 *
 * Kept as the simple hit test for callers that only need to know whether a stroke was touched;
 * the eraser itself uses `eraseStrokes` to remove only the covered part.
 */
export function strokeHit(points: Point[], x: number, y: number, radius = ERASE_RADIUS): boolean {
  if (points.length === 0) return false;
  if (points.length === 1) return distance(x, y, points[0].x, points[0].y) <= radius;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (segmentDistance(x, y, from.x, from.y, to.x, to.y) <= radius) return true;
  }
  return false;
}

/**
 * Removes the part of each stroke covered by the eraser trail.
 *
 * Every segment that enters the trail is clipped at the radius, so a stroke splits into the
 * pieces that remain on either side instead of disappearing whole. Untouched strokes keep the
 * same object; the input array is returned unchanged when nothing was hit, which lets the page
 * state machine skip empty undo steps.
 */
export function eraseStrokes(
  strokes: Stroke[],
  path: ReadonlyArray<ErasePoint>,
  radius = ERASE_RADIUS,
): Stroke[] {
  if (strokes.length === 0 || path.length === 0) return strokes;
  const probes = resamplePath(path, Math.max(1, radius / PROBE_DIVISOR));
  const area = boundsOf(probes);
  let changed = false;
  const next: Stroke[] = [];

  for (const stroke of strokes) {
    const bits = boundsOf(stroke.points);
    if (
      bits.maxX < area.minX - radius ||
      bits.minX > area.maxX + radius ||
      bits.maxY < area.minY - radius ||
      bits.minY > area.maxY + radius
    ) {
      next.push(stroke);
      continue;
    }
    const pieces = erasePoints(stroke.points, probes, radius);
    if (pieces.length === 1 && pieces[0] === stroke.points) {
      next.push(stroke);
      continue;
    }
    changed = true;
    for (const points of pieces) next.push({ ...stroke, points });
  }

  return changed ? next : strokes;
}

/** Remaining pieces of one polyline after subtracting the disks of the eraser trail. */
function erasePoints(points: Point[], probes: ErasePoint[], radius: number): Point[][] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    const point = points[0];
    const covered = probes.some((probe) => distance(point.x, point.y, probe.x, probe.y) <= radius);
    return covered ? [] : [points];
  }

  const pieces: Point[][] = [];
  let current: Point[] = [];
  let open = false;
  let changed = false;

  const flush = () => {
    if (current.length > 0) pieces.push(current);
    current = [];
    open = false;
  };

  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (distance(from.x, from.y, to.x, to.y) === 0) {
      const covered = probes.some((probe) => distance(from.x, from.y, probe.x, probe.y) <= radius);
      if (covered) {
        changed = true;
        flush();
      }
      continue;
    }

    const cuts = cutIntervals(from, to, probes, radius);
    if (cuts.length > 0) changed = true;
    const kept = complement(cuts);
    if (kept.length === 0) {
      flush();
      continue;
    }

    for (const [start, end] of kept) {
      if (!open || start > EPSILON) {
        flush();
        current = [along(from, to, start)];
      }
      current.push(along(from, to, end));
      open = end >= 1 - EPSILON;
      if (!open) flush();
    }
  }
  flush();

  if (!changed) return [points];
  return pieces;
}

/** Intervals of `[0, 1]` where the segment lies inside one of the eraser disks. */
function cutIntervals(
  from: Point,
  to: Point,
  probes: ErasePoint[],
  radius: number,
): Array<[number, number]> {
  const intervals: Array<[number, number]> = [];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;

  for (const probe of probes) {
    const fx = from.x - probe.x;
    const fy = from.y - probe.y;
    const c = fx * fx + fy * fy - radius * radius;
    const b = 2 * (fx * dx + fy * dy);
    const discriminant = b * b - 4 * lengthSquared * c;
    if (discriminant < 0) continue;
    const root = Math.sqrt(discriminant);
    const start = Math.max(0, (-b - root) / (2 * lengthSquared));
    const end = Math.min(1, (-b + root) / (2 * lengthSquared));
    if (end - start > EPSILON) intervals.push([start, end]);
  }

  intervals.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
  const merged: Array<[number, number]> = [];
  for (const interval of intervals) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1] + EPSILON) {
      last[1] = Math.max(last[1], interval[1]);
    } else {
      merged.push([interval[0], interval[1]]);
    }
  }
  return merged;
}

/** Complement of the removed intervals in `[0, 1]`, in ascending order. */
function complement(cuts: ReadonlyArray<[number, number]>): Array<[number, number]> {
  const kept: Array<[number, number]> = [];
  let cursor = 0;
  for (const [start, end] of cuts) {
    if (start > cursor + EPSILON) kept.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < 1 - EPSILON) kept.push([cursor, 1]);
  return kept;
}

function resamplePath(path: ReadonlyArray<ErasePoint>, step: number): ErasePoint[] {
  const probes: ErasePoint[] = [{ x: path[0].x, y: path[0].y }];
  for (let index = 1; index < path.length; index += 1) {
    const from = path[index - 1];
    const to = path[index];
    const length = distance(from.x, from.y, to.x, to.y);
    if (length === 0) continue;
    const steps = Math.max(1, Math.ceil(length / step));
    for (let part = 1; part <= steps; part += 1) {
      const ratio = part / steps;
      probes.push({
        x: from.x + (to.x - from.x) * ratio,
        y: from.y + (to.y - from.y) * ratio,
      });
    }
  }
  return probes;
}

function along(from: Point, to: Point, ratio: number): Point {
  return {
    x: from.x + (to.x - from.x) * ratio,
    y: from.y + (to.y - from.y) * ratio,
    pressure: from.pressure + (to.pressure - from.pressure) * ratio,
    tilt_x: from.tilt_x + (to.tilt_x - from.tilt_x) * ratio,
    tilt_y: from.tilt_y + (to.tilt_y - from.tilt_y) * ratio,
    time_us: Math.round(from.time_us + (to.time_us - from.time_us) * ratio),
  };
}

function boundsOf(points: ReadonlyArray<ErasePoint>): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = minX;
  let maxY = minY;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY };
}

function distance(x: number, y: number, ax: number, ay: number): number {
  return Math.hypot(x - ax, y - ay);
}

function segmentDistance(
  x: number,
  y: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(x, y, ax, ay);
  const ratio = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared));
  return distance(x, y, ax + ratio * dx, ay + ratio * dy);
}
