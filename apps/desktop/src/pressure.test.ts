import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESSURE_SETTINGS,
  mapPressure,
  PRESSURE_CURVES,
  PRESSURE_PROFILES,
  pressureCurveValue,
} from "./pressure";

describe("pressure response", () => {
  it("maps contact at or below the profile threshold to zero", () => {
    expect(mapPressure(0, DEFAULT_PRESSURE_SETTINGS)).toBe(0);
    expect(mapPressure(PRESSURE_PROFILES.balanced, DEFAULT_PRESSURE_SETTINGS)).toBe(0);
    expect(mapPressure(0.05, { profile: "firm", curve: "linear" })).toBe(0);
    expect(mapPressure(0.05, { profile: "soft", curve: "linear" })).toBeGreaterThan(0);
  });

  it("rescales the range above the threshold to reach one at full pressure", () => {
    expect(mapPressure(1, DEFAULT_PRESSURE_SETTINGS)).toBe(1);
    const linear = mapPressure(0.54, { profile: "balanced", curve: "linear" });
    expect(linear).toBeCloseTo(0.5, 5);
  });

  it("keeps every curve pinned to its endpoints and non-decreasing", () => {
    for (const curve of PRESSURE_CURVES) {
      expect(pressureCurveValue(0, curve)).toBe(0);
      expect(pressureCurveValue(1, curve)).toBe(1);
      let previous = 0;
      for (let step = 1; step <= 100; step += 1) {
        const value = pressureCurveValue(step / 100, curve);
        expect(value).toBeGreaterThanOrEqual(previous);
        expect(value).toBeLessThanOrEqual(1);
        previous = value;
      }
    }
  });

  it("shapes the exponential curve below the linear diagonal", () => {
    expect(pressureCurveValue(0.5, "exponential")).toBeLessThan(0.5);
    expect(pressureCurveValue(0.5, "logarithmic")).toBeGreaterThan(0.5);
  });

  it("returns zero for non-finite input", () => {
    expect(mapPressure(Number.NaN)).toBe(0);
    expect(mapPressure(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
