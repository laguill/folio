/** Actions a physical tablet button can trigger from the notebook. */
export type TabletAction =
  | "none"
  | "undo"
  | "pen"
  | "highlighter"
  | "pencil"
  | "radial"
  | "cycleColor"
  | "cycleTool"
  | "eraser"
  | "eraseHold"
  | "note"
  | "zoomIn"
  | "previousPage"
  | "nextPage"
  | "fitPage"
  | "zoomOut"
  | "resetZoom"
  | "focus"
  | "shapes"
  | "save"
  | "open"
  | "annotate";

export const TABLET_ACTIONS: readonly TabletAction[] = [
  "none",
  "undo",
  "pen",
  "highlighter",
  "pencil",
  "radial",
  "cycleColor",
  "cycleTool",
  "eraser",
  "eraseHold",
  "note",
  "zoomIn",
  "previousPage",
  "nextPage",
  "fitPage",
  "zoomOut",
  "resetZoom",
  "focus",
  "shapes",
  "save",
  "open",
  "annotate",
];

/** Linux evdev codes of the XP-Pen Deco LW: BTN_0..BTN_7 on the pad, BTN_STYLUS and BTN_STYLUS2. */
export const EXPRESS_KEY_CODES = [0x100, 0x101, 0x102, 0x103, 0x104, 0x105, 0x106, 0x107] as const;
export const STYLUS_BUTTON_CODES = [0x14b, 0x14c] as const;
export const KNOWN_TABLET_BUTTON_CODES: readonly number[] = [
  ...EXPRESS_KEY_CODES,
  ...STYLUS_BUTTON_CODES,
];

export const TABLET_BINDINGS_STORAGE = "folio.tablet.buttons";

/** Stable identifier for a button: its evdev code in hexadecimal. */
export function tabletButtonId(code: number): string {
  return `0x${code.toString(16)}`;
}

export type TabletBindings = Record<string, TabletAction>;

/** Every known Deco LW button starts with an action, editable in the Tablet buttons panel. */
export const DEFAULT_TABLET_BINDINGS: TabletBindings = {
  [tabletButtonId(0x100)]: "undo",
  [tabletButtonId(0x101)]: "cycleTool",
  [tabletButtonId(0x102)]: "cycleColor",
  [tabletButtonId(0x103)]: "shapes",
  [tabletButtonId(0x104)]: "focus",
  [tabletButtonId(0x105)]: "save",
  [tabletButtonId(0x106)]: "open",
  [tabletButtonId(0x107)]: "annotate",
  [tabletButtonId(0x14b)]: "eraseHold",
  [tabletButtonId(0x14c)]: "radial",
};

export const NOTEBOOK_BINDINGS: TabletBindings = {
  ...DEFAULT_TABLET_BINDINGS,
  [tabletButtonId(0x104)]: "zoomIn",
  [tabletButtonId(0x105)]: "zoomOut",
  [tabletButtonId(0x106)]: "resetZoom",
  [tabletButtonId(0x107)]: "save",
};

export function isTabletAction(value: unknown): value is TabletAction {
  return typeof value === "string" && (TABLET_ACTIONS as readonly string[]).includes(value);
}

/** Reads saved assignments over the defaults; malformed storage falls back to the defaults. */
export function readTabletBindings(): TabletBindings {
  const bindings: TabletBindings = { ...DEFAULT_TABLET_BINDINGS };
  try {
    const stored = localStorage.getItem(TABLET_BINDINGS_STORAGE);
    if (!stored) return bindings;
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return bindings;
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (isTabletAction(value)) bindings[id] = value;
    }
  } catch {
    // A full or blocked store must not stop drawing.
  }
  return bindings;
}

export function writeTabletBindings(bindings: TabletBindings): boolean {
  try {
    localStorage.setItem(TABLET_BINDINGS_STORAGE, JSON.stringify(bindings));
    return true;
  } catch {
    return false;
  }
}

export function actionForButton(bindings: TabletBindings, code: number): TabletAction {
  return bindings[tabletButtonId(code)] ?? "none";
}

/** Known buttons first, then any other button code seen while the panel is listening. */
export function tabletButtonCodes(detected: readonly number[]): number[] {
  const known = new Set<number>(KNOWN_TABLET_BUTTON_CODES);
  const extra = [...new Set(detected)].filter((code) => !known.has(code)).sort((a, b) => a - b);
  return [...KNOWN_TABLET_BUTTON_CODES, ...extra];
}

const eraseHeld = new Set<number>();

/** Tracks buttons whose assigned action is eraseHold, so Paper can erase while they are down. */
export function setEraseHold(code: number, held: boolean): void {
  if (held) eraseHeld.add(code);
  else eraseHeld.delete(code);
}

export function clearEraseHold(code: number): void {
  eraseHeld.delete(code);
}

export function clearEraseHolds(): void {
  eraseHeld.clear();
}

export function isEraseHeld(): boolean {
  return eraseHeld.size > 0;
}
