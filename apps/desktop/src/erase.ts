import type { Point } from "./folio";

/** Tool that is active on the page. */
export type Tool = "pen" | "eraser";

/** Default radius, in page pixels, within which the eraser removes a stroke. */
export const ERASE_RADIUS = 12;

/**
 * True when any segment of the stroke passes within `radius` of the point.
 *
 * The eraser removes a whole stroke rather than carving pixels, so the test only has to answer
 * whether the pen came close to the line. Distance is measured to each segment, not to the
 * sampled points, because points are dense enough that a hit between two of them must still
 * count.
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
