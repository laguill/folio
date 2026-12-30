export const PAGE_FORMAT = "folio.page/2";
export const PAGE_VERSION = 2;
export const DEFAULT_INK = "#1b1725";
export const LOCALE_STORAGE_KEY = "folio.locale";

/** A stylus sample, matching `folio_core::Point`. */
export type Point = {
  x: number;
  y: number;
  pressure: number;
  tilt_x: number;
  tilt_y: number;
  time_us: number;
};

export type Stroke = {
  points: Point[];
  brush?: "highlighter" | "pencil";
  /** `#RRGGBB`, persisted in page format version 2. */
  color: string;
};

/** One pressure and tilt sample read from evdev by the desktop shell. */
export type PenSample = {
  /** Raw tablet X, in device units. */
  x: number;
  /** Raw tablet Y, in device units. */
  y: number;
  pressure: number;
  tilt_x: number;
  tilt_y: number;
  /** True while either side button of the stylus is held down. */
  stylus_button: boolean;
  time_us: number;
};

/** One physical tablet button edge, read from evdev by the desktop shell. */
export type TabletButton = {
  /** Linux evdev code, for example 256 for `BTN_0` or 331 for `BTN_STYLUS`. */
  code: number;
  pressed: boolean;
  time_us: number;
};

export type StickyNote = { id: string; x: number; y: number; text: string; color: string };

/** One page, matching `folio_core::Page`. */
export type Page = {
  format: string;
  version: number;
  width: number;
  height: number;
  strokes: Stroke[];
  notes?: StickyNote[];
};

export type SavePreferences = {
  /** Null means the shell uses its app-data fallback. */
  defaultFolder: string | null;
  /** Null means no explicit choice: detect the system language. */
  locale: string | null;
};

/** An app-authored failure whose message can be rendered in the active language. */
export class FolioError extends Error {
  readonly messageKey: import("./i18n").MessageKey;

  constructor(messageKey: import("./i18n").MessageKey) {
    super(messageKey);
    this.name = "FolioError";
    this.messageKey = messageKey;
  }
}

export type UpdateDownloadEvent =
  | { event: "Started"; data: { contentLength?: number } }
  | { event: "Progress"; data: { chunkLength: number } }
  | { event: "Finished" };

export type AvailableUpdate = {
  version: string;
  notes: string | null;
  install: (onProgress: (event: UpdateDownloadEvent) => void) => Promise<void>;
};

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
type Listen = <T>(event: string, handler: (event: { payload: T }) => void) => Promise<() => void>;
type Emit = (event: string, payload?: unknown) => Promise<void>;
type OpenDialog = (options: {
  directory?: boolean;
  multiple?: boolean;
  title?: string;
}) => Promise<string | string[] | null>;
type NativeUpdate = {
  version: string;
  body?: string;
  downloadAndInstall: (onProgress: (event: UpdateDownloadEvent) => void) => Promise<void>;
};
type CheckForUpdates = () => Promise<NativeUpdate | null>;
type Relaunch = () => Promise<void>;

// `withGlobalTauri` injects the API, so the app needs no npm package for it.
const tauri = (
  globalThis as {
    __TAURI__?: {
      core?: { invoke?: Invoke };
      event?: { listen?: Listen; emit?: Emit };
      dialog?: { open?: OpenDialog };
      updater?: { check?: CheckForUpdates };
      process?: { relaunch?: Relaunch };
      window?: {
        getCurrentWindow: () => {
          onCloseRequested: (
            handler: (event: { preventDefault: () => void }) => Promise<void>,
          ) => Promise<() => void>;
        };
      };
    };
  }
).__TAURI__;

/** True when the page runs inside the Tauri shell. */
export const isDesktop = typeof tauri?.core?.invoke === "function";

export async function exportMarkdown(text: string, name: string) {
  const quarto = /\.qmd$/i.test(name);
  if (tauri?.core?.invoke) {
    return (await tauri.core.invoke("export_markdown", { text, quarto })) === true;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/\.(q?md)$/i, "-copy.$1");
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

export async function guardClose(canClose: () => Promise<boolean>) {
  return tauri?.window?.getCurrentWindow().onCloseRequested(async (event) => {
    if (!(await canClose())) event.preventDefault();
  });
}

export async function notebookIndex(
  folder: string | null,
  expected: string | null = null,
  data: string | null = null,
): Promise<[string, string | null]> {
  if (!tauri?.core?.invoke) return ["", null];
  return (await tauri.core.invoke("notebook_index", { folder, expected, data })) as [
    string,
    string | null,
  ];
}

export function newPage(width: number, height: number): Page {
  return { format: PAGE_FORMAT, version: PAGE_VERSION, width, height, strokes: [] };
}

export async function savePage(page: Page, folder?: string | null): Promise<string> {
  if (!tauri?.core?.invoke) throw new FolioError("errors.saveDesktop");
  return (await tauri.core.invoke("save_page", {
    page,
    folder: folder ?? null,
  })) as string;
}

export async function loadPage(folder?: string | null): Promise<Page | null> {
  if (!tauri?.core?.invoke) throw new FolioError("errors.loadDesktop");
  return (await tauri.core.invoke("load_page", {
    folder: folder ?? null,
  })) as Page | null;
}

/** Reads the persisted default folder and locale. The web build uses localStorage. */
export async function loadPreferences(): Promise<SavePreferences> {
  if (!tauri?.core?.invoke) {
    return { defaultFolder: null, locale: localStorage.getItem(LOCALE_STORAGE_KEY) };
  }
  return (await tauri.core.invoke("load_preferences")) as SavePreferences;
}

/** Persists the default folder, or clears it when `folder` is null. */
export async function saveDefaultFolder(folder: string | null): Promise<SavePreferences> {
  if (!tauri?.core?.invoke) {
    throw new FolioError("errors.defaultFolderDesktop");
  }
  return (await tauri.core.invoke("set_default_folder", {
    folder,
  })) as SavePreferences;
}

/** Persists the locale in the desktop settings file or in the web preview store. */
export async function saveLocale(locale: "en" | "fr"): Promise<SavePreferences> {
  if (!tauri?.core?.invoke) {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    return { defaultFolder: null, locale };
  }
  return (await tauri.core.invoke("set_locale", { locale })) as SavePreferences;
}

/** Keeps the overlay's independent webview on the language chosen in the shell. */
export async function emitLocaleChanged(locale: "en" | "fr"): Promise<void> {
  try {
    await tauri?.event?.emit?.("locale-changed", locale);
  } catch {
    // Locale synchronization is best-effort; the overlay also reads preferences.
  }
}

export type FlatpakStatus = "checking" | "current" | "installed" | "failed";
export async function onFlatpakUpdate(report: (status: FlatpakStatus) => void) {
  return tauri?.event?.listen?.<FlatpakStatus>("flatpak-update", (event) => report(event.payload));
}

/** Flatpak sends the result asynchronously through the system portal. */
export async function checkForUpdates(): Promise<AvailableUpdate | null | "flatpak"> {
  if (tauri?.core?.invoke && (await tauri.core.invoke("is_flatpak")) === true) {
    try {
      await tauri.core.invoke("flatpak_update");
    } catch {
      throw new FolioError("errors.flatpakUpdate");
    }
    return "flatpak";
  }
  const check = tauri?.updater?.check;
  if (!check) {
    if (!isDesktop) return null;
    throw new FolioError("errors.updatesUnavailable");
  }
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    notes: update.body ?? null,
    async install(onProgress) {
      await update.downloadAndInstall(onProgress);
      await tauri?.process?.relaunch?.();
    },
  };
}

/** Opens the native directory picker. Returns null when the user cancels. */
export async function pickFolder(title: string): Promise<string | null> {
  const open = tauri?.dialog?.open;
  if (!open) throw new FolioError("errors.folderPickerDesktop");
  const selected = await open({ directory: true, multiple: false, title });
  if (typeof selected === "string") return selected;
  return Array.isArray(selected) ? (selected[0] ?? null) : null;
}

/**
 * Subscribes to pressure and tilt read from evdev. Outside the desktop shell, or when the
 * shell has no event API, returns a no-op so the canvas keeps using pointer values.
 */
export async function onPenSample(handler: (sample: PenSample) => void): Promise<() => void> {
  const listen = tauri?.event?.listen;
  if (!listen) return () => {};
  return listen<PenSample>("pen-sample", (event) => handler(event.payload));
}

/** Subscribes to tablet and stylus button edges emitted on Linux. */
export async function onTabletButton(handler: (button: TabletButton) => void): Promise<() => void> {
  const listen = tauri?.event?.listen;
  if (!listen) return () => {};
  return listen<TabletButton>("tablet-button", (event) => handler(event.payload));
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
