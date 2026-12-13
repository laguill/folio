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

/** One page, matching `folio_core::Page`. */
export type Page = {
  format: string;
  version: number;
  width: number;
  height: number;
  strokes: Stroke[];
};

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

// `withGlobalTauri` injects the API, so the app needs no npm package for it.
const tauri = (globalThis as { __TAURI__?: { core?: { invoke?: Invoke } } }).__TAURI__;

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
