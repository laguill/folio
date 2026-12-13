import type { Point } from "./folio";

/**
 * Lines printed by the watch stream, so an agent can read what the canvas recorded without a
 * screenshot. They are pure strings: the desktop shell decides where they go.
 */

/** Interval, in milliseconds, above which a stroke lost samples between two points. */
const GAP_MS = 50;

function range(values: number[], digits: number): string {
  if (values.length === 0) return "none";
  let low = values[0];
  let high = values[0];
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  return `${low.toFixed(digits)}..${high.toFixed(digits)}`;
}

/** One finished stroke: density, pressure spread, tilt spread and how many gaps it contains. */
export function strokeLine(points: Point[]): string {
  const intervals = Math.max(0, points.length - 1);
  const first = points[0]?.time_us ?? 0;
  const last = points[points.length - 1]?.time_us ?? 0;
  const span = last - first;
  const cadence = span > 0 ? (intervals * 1_000_000) / span : 0;
  let gaps = 0;
  for (let index = 1; index < points.length; index += 1) {
    if (points[index].time_us - points[index - 1].time_us > GAP_MS * 1000) gaps += 1;
  }
  return [
    "stroke",
    `points=${points.length}`,
    `cadence=${cadence.toFixed(1)}`,
    `p=${range(
      points.map((point) => point.pressure),
      2,
    )}`,
    `tiltx=${range(
      points.map((point) => point.tilt_x),
      1,
    )}`,
    `gaps=${gaps}`,
  ].join(" ");
}

/** A stroke still in progress, sent at intervals so a long stroke is visible while it happens. */
export function liveLine(points: Point[]): string {
  const latest = points[points.length - 1];
  if (!latest) return "live points=0";
  return [
    "live",
    `points=${points.length}`,
    `p=${latest.pressure.toFixed(3)}`,
    `tilt=${latest.tilt_x.toFixed(1)},${latest.tilt_y.toFixed(1)}`,
  ].join(" ");
}
