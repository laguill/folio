import { afterEach, describe, expect, it } from "vitest";
import {
  actionForButton,
  clearEraseHolds,
  DEFAULT_TABLET_BINDINGS,
  EXPRESS_KEY_CODES,
  isEraseHeld,
  KNOWN_TABLET_BUTTON_CODES,
  readTabletBindings,
  STYLUS_BUTTON_CODES,
  setEraseHold,
  TABLET_ACTIONS,
  TABLET_BINDINGS_STORAGE,
  tabletButtonCodes,
  tabletButtonId,
  writeTabletBindings,
} from "./tablet-buttons";

afterEach(() => {
  localStorage.clear();
  clearEraseHolds();
});

describe("tablet button bindings", () => {
  it("gives every known Deco LW button a default action", () => {
    expect(KNOWN_TABLET_BUTTON_CODES).toHaveLength(10);
    for (const code of KNOWN_TABLET_BUTTON_CODES) {
      const action = actionForButton(DEFAULT_TABLET_BINDINGS, code);
      expect(action).not.toBe("none");
      expect(TABLET_ACTIONS).toContain(action);
    }
    expect(actionForButton(DEFAULT_TABLET_BINDINGS, 331)).toBe("eraseHold");
    expect(actionForButton(DEFAULT_TABLET_BINDINGS, 332)).toBe("radial");
    expect(actionForButton(DEFAULT_TABLET_BINDINGS, 0x102)).toBe("cycleColor");
    expect(actionForButton(DEFAULT_TABLET_BINDINGS, 0x100)).toBe("undo");
  });

  it("reads saved assignments over the defaults and falls back on malformed storage", () => {
    localStorage.setItem(
      TABLET_BINDINGS_STORAGE,
      JSON.stringify({ [tabletButtonId(0x100)]: "eraser", [tabletButtonId(264)]: "save" }),
    );
    const saved = readTabletBindings();
    expect(actionForButton(saved, 0x100)).toBe("eraser");
    expect(actionForButton(saved, 0x101)).toBe("cycleTool");
    expect(actionForButton(saved, 264)).toBe("save");

    localStorage.setItem(TABLET_BINDINGS_STORAGE, "{not json");
    expect(actionForButton(readTabletBindings(), 0x100)).toBe("undo");
  });

  it("persists a reassignment including an explicit unassigned choice", () => {
    const bindings = { ...readTabletBindings(), [tabletButtonId(0x100)]: "none" as const };
    writeTabletBindings(bindings);

    const reloaded = readTabletBindings();
    expect(actionForButton(reloaded, 0x100)).toBe("none");
    expect(actionForButton(reloaded, 0x101)).toBe("cycleTool");
  });

  it("lists known buttons first and appends unknown detected codes once, sorted", () => {
    const codes = tabletButtonCodes([0x102, 264, 265, 264, 300]);
    expect(codes.slice(0, KNOWN_TABLET_BUTTON_CODES.length)).toEqual([
      ...EXPRESS_KEY_CODES,
      ...STYLUS_BUTTON_CODES,
    ]);
    expect(codes.slice(KNOWN_TABLET_BUTTON_CODES.length)).toEqual([264, 265, 300]);
  });

  it("tracks temporary erasing while any eraseHold button is down", () => {
    expect(isEraseHeld()).toBe(false);
    setEraseHold(0x14b, true);
    expect(isEraseHeld()).toBe(true);
    setEraseHold(0x14b, false);
    expect(isEraseHeld()).toBe(false);
  });
});
