/**
 * Maps raw stylus pressure to the pressure stored on a point.
 *
 * Inspired by allient/folio: contact below an activation threshold is treated as hover and
 * mapped to zero, the rest is rescaled and passed through a response curve.
 */

export type PressureProfile = "soft" | "balanced" | "firm";
export type PressureCurve = "linear" | "exponential" | "logarithmic" | "s-curve";

export type PressureSettings = {
  profile: PressureProfile;
  curve: PressureCurve;
};

export const PRESSURE_PROFILES: Record<PressureProfile, number> = {
  soft: 0.03,
  balanced: 0.08,
  firm: 0.16,
};

export const PRESSURE_CURVES: readonly PressureCurve[] = [
  "linear",
  "exponential",
  "logarithmic",
  "s-curve",
];

export const PRESSURE_PROFILE_IDS: readonly PressureProfile[] = ["soft", "balanced", "firm"];

export const DEFAULT_PRESSURE_SETTINGS: PressureSettings = {
  profile: "balanced",
  curve: "exponential",
};

/** Control points for each curve, with both endpoints pinned to 0 and 1. */
const CURVE_POINTS: Record<PressureCurve, ReadonlyArray<readonly [number, number]>> = {
  linear: [
    [0, 0],
    [1, 1],
  ],
  exponential: [
    [0, 0],
    [0.66, 0.33],
    [1, 1],
  ],
  logarithmic: [
    [0, 0],
    [0.33, 0.66],
    [1, 1],
  ],
  "s-curve": [
    [0, 0],
    [0.3, 0.12],
    [0.7, 0.88],
    [1, 1],
  ],
};

/** Smoothstep interpolation between the curve's sorted control points. */
export function pressureCurveValue(value: number, curve: PressureCurve): number {
  const x = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  if (x === 0) return 0;
  if (x === 1) return 1;
  const points = CURVE_POINTS[curve] ?? CURVE_POINTS.linear;
  for (let index = 1; index < points.length; index += 1) {
    const [x0, y0] = points[index - 1];
    const [x1, y1] = points[index];
    if (x <= x1) {
      const t = (x - x0) / (x1 - x0);
      const eased = t * t * (3 - 2 * t);
      return y0 + (y1 - y0) * eased;
    }
  }
  return 1;
}

/** Raw stylus pressure in `[0, 1]` to the pressure stored on a point in `[0, 1]`. */
export function mapPressure(
  raw: number,
  settings: PressureSettings = DEFAULT_PRESSURE_SETTINGS,
): number {
  if (!Number.isFinite(raw)) return 0;
  const threshold = PRESSURE_PROFILES[settings.profile] ?? 0;
  const clamped = Math.min(1, Math.max(0, raw));
  if (clamped <= threshold) return 0;
  const rescaled = (clamped - threshold) / Math.max(0.0001, 1 - threshold);
  return pressureCurveValue(rescaled, settings.curve);
}
