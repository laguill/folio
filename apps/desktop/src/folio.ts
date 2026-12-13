export const PAGE_FORMAT = "folio.page/1";
export const PAGE_VERSION = 1;

/** A stylus sample, matching `folio_core::Point`. */
export type Point = {
  x: number;
  y: number;
  pressure: number;
  tilt_x: number;
  tilt_y: number;
  time_us: number;
};

export type Stroke = { points: Point[] };

/** One pressure and tilt sample read from evdev by the desktop shell. */
export type PenSample = {
  /** Raw tablet X, in device units. */
  x: number;
  /** Raw tablet Y, in device units. */
  y: number;
  pressure: number;
  tilt_x: number;
  tilt_y: number;
  time_us: number;
};

/** One page, matching `folio_core::Page`. */
export type Page = {
  format: string;
  version: number;
  width: number;
  height: number;
  strokes: Stroke[];
};

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
type Listen = (
  event: string,
  handler: (event: { payload: PenSample }) => void,
) => Promise<() => void>;

// `withGlobalTauri` injects the API, so the app needs no npm package for it.
const tauri = (
  globalThis as {
    __TAURI__?: {
      core?: { invoke?: Invoke };
      event?: { listen?: Listen };
    };
  }
).__TAURI__;

/** True when the page runs inside the Tauri shell. */
export const isDesktop = typeof tauri?.core?.invoke === "function";

export function newPage(width: number, height: number): Page {
  return { format: PAGE_FORMAT, version: PAGE_VERSION, width, height, strokes: [] };
}

export async function savePage(page: Page): Promise<string> {
  if (!tauri?.core?.invoke) throw new Error("Saving needs the desktop app.");
  return (await tauri.core.invoke("save_page", { page })) as string;
}

export async function loadPage(): Promise<Page | null> {
  if (!tauri?.core?.invoke) throw new Error("Reopening needs the desktop app.");
  return (await tauri.core.invoke("load_page")) as Page | null;
}

/**
 * Subscribes to pressure and tilt read from evdev. Outside the desktop shell, or when the
 * shell has no event API, returns a no-op so the canvas keeps using pointer values.
 */
export async function onPenSample(handler: (sample: PenSample) => void): Promise<() => void> {
  const listen = tauri?.event?.listen;
  if (!listen) return () => {};
  return listen("pen-sample", (event) => handler(event.payload));
}

/**
 * True when the shell was started with `FOLIO_WATCH=1`. An agent reads the lines that
 * `watch` prints on the process output, and the canvas saves each stroke as it is drawn.
 */
export async function watchEnabled(): Promise<boolean> {
  if (!tauri?.core?.invoke) return false;
  try {
    return (await tauri.core.invoke("watch_enabled")) === true;
  } catch {
    return false;
  }
}

/** Prints one watch line on the shell output. Silent unless the watch mode is on. */
export function watch(line: string): void {
  void tauri?.core?.invoke?.("watch", { line })?.catch(() => {});
}
