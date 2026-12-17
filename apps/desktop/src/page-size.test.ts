import { describe, expect, it } from "vitest";

import { pageDimensions, sizeOfPage } from "./page-size";
import { MM } from "./paper-theme";

describe("pageDimensions", () => {
  it("gives A4 and A5 their millimetre size in CSS pixels", () => {
    const a4 = pageDimensions("a4", { width: 10, height: 10 });
    expect(a4.width).toBe(Math.round(210 * MM));
    expect(a4.height).toBe(Math.round(297 * MM));
    const a5 = pageDimensions("a5", { width: 10, height: 10 });
    expect(a5.width).toBe(Math.round(148 * MM));
    expect(a5.height).toBe(Math.round(210 * MM));
  });

  it("fills the shell on an infinite page", () => {
    expect(pageDimensions("infinite", { width: 900, height: 600 })).toEqual({
      width: 900,
      height: 600,
    });
  });
});

describe("sizeOfPage", () => {
  it("recognises a saved A4 or A5 page and falls back to infinite", () => {
    const a4 = pageDimensions("a4", { width: 0, height: 0 });
    expect(sizeOfPage(a4.width, a4.height)).toBe("a4");
    const a5 = pageDimensions("a5", { width: 0, height: 0 });
    expect(sizeOfPage(a5.width, a5.height)).toBe("a5");
    expect(sizeOfPage(1280, 772)).toBe("infinite");
  });
});
