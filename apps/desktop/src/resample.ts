/**
 * Places evdev samples between two pointer events.
 *
 * The compositor maps raw tablet coordinates onto the page with an affine transform, so the
 * two ends of one pointer interval define that transform locally: no global calibration and
 * no user step. Interpolation is clamped to the interval, so a sample that arrives late can
 * never push ink outside the segment the pointer actually travelled.
 */

/** Raw tablet coordinates and the page position they were drawn at. */
export type Anchor = {
  rawX: number;
  rawY: number;
  x: number;
  y: number;
};

/** Smallest raw movement, in device units, that makes a ratio trustworthy. */
const MIN_RAW_SPAN = 2;

/**
 * Returns where one raw sample sits on the page, given the two anchors of its interval.
 *
 * Each axis is interpolated on its own, because the tablet and the screen do not share a
 * scale. An axis that barely moved keeps the anchor position instead of dividing by noise.
 */
export function place(
  sample: { x: number; y: number },
  from: Anchor,
  to: Anchor,
): { x: number; y: number } {
  return {
    x: along(sample.x, from.rawX, to.rawX, from.x, to.x),
    y: along(sample.y, from.rawY, to.rawY, from.y, to.y),
  };
}

function along(value: number, rawFrom: number, rawTo: number, from: number, to: number): number {
  const span = rawTo - rawFrom;
  if (Math.abs(span) < MIN_RAW_SPAN) return from;
  const ratio = Math.min(1, Math.max(0, (value - rawFrom) / span));
  return from + (to - from) * ratio;
}
