import type { AnnotationSession } from "../annotation-format";
import { FolioError } from "../folio";

export type OverlayMode = "drawing" | "click-through";

export type OverlayInfo = {
  visible: boolean;
  mode: OverlayMode;
  persist: boolean;
  excludeFromCapture: boolean;
  captureExclusionSupported: boolean;
  platform: string;
  shortcuts: {
    showHide: string;
    toggleMode: string;
  };
  shortcutErrors: string[];
};

export type AnnotationPreferences = {
  persist: boolean;
  excludeFromCapture: boolean;
};

export type OverlayPreferences = {
  defaultFolder: string | null;
  annotations: AnnotationPreferences;
};

export type ExportResult = {
  pngPath: string;
  jsonPath: string;
};

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
type Listen = <T>(event: string, handler: (event: { payload: T }) => void) => Promise<() => void>;
type SaveDialog = (options: {
  title?: string;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
}) => Promise<string | null>;

const tauri = (
  globalThis as {
    __TAURI__?: {
      core?: { invoke?: Invoke };
      event?: { listen?: Listen };
      dialog?: { save?: SaveDialog };
    };
  }
).__TAURI__;

/** True when the page runs inside the Tauri shell. */
export const overlayAvailable = typeof tauri?.core?.invoke === "function";

const browserInfo: OverlayInfo = {
  visible: true,
  mode: "drawing",
  persist: false,
  excludeFromCapture: false,
  captureExclusionSupported: false,
  platform: "web",
  shortcuts: { showHide: "Ctrl+Shift+A", toggleMode: "Ctrl+Shift+D" },
  shortcutErrors: [],
};

function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!tauri?.core?.invoke) {
    return Promise.reject(new FolioError("errors.annotationDesktop"));
  }
  return tauri.core.invoke(command, args) as Promise<T>;
}

export function showOverlay(): Promise<boolean> {
  return invoke<boolean>("show_overlay");
}

export function hideOverlay(): Promise<boolean> {
  return invoke<boolean>("hide_overlay");
}

export function toggleOverlay(): Promise<boolean> {
  return invoke<boolean>("toggle_overlay");
}

export function setOverlayMode(mode: OverlayMode): Promise<void> {
  return invoke<void>("set_overlay_mode", { mode });
}

export async function getOverlayInfo(): Promise<OverlayInfo> {
  if (!overlayAvailable) return browserInfo;
  return invoke<OverlayInfo>("overlay_info");
}

export async function loadAnnotationSession(): Promise<AnnotationSession | null> {
  if (!overlayAvailable) return null;
  return invoke<AnnotationSession | null>("load_annotation_session");
}

export async function saveAnnotationSession(session: AnnotationSession): Promise<boolean> {
  if (!overlayAvailable) return false;
  return invoke<boolean>("save_annotation_session", { session });
}

export async function setAnnotationPersistence(
  enabled: boolean,
  session: AnnotationSession | null,
): Promise<OverlayPreferences> {
  return invoke<OverlayPreferences>("set_annotation_persistence", { enabled, session });
}

export async function setCaptureExclusion(enabled: boolean): Promise<void> {
  await invoke<void>("set_capture_exclusion", { enabled });
}

export async function exportAnnotations(
  path: string,
  pngDataUrl: string,
  session: AnnotationSession,
): Promise<ExportResult> {
  return invoke<ExportResult>("export_annotations", { path, pngDataUrl, session });
}

/** Opens the native PNG save dialog. Returns null when the user cancels. */
export async function pickExportPath(title: string, filterName: string): Promise<string | null> {
  const save = tauri?.dialog?.save;
  if (!save) throw new FolioError("errors.annotationExportDesktop");
  return save({
    title,
    defaultPath: "folio-annotations.png",
    filters: [{ name: filterName, extensions: ["png"] }],
  });
}

export async function onOverlayMode(handler: (mode: OverlayMode) => void): Promise<() => void> {
  const listen = tauri?.event?.listen;
  if (!listen) return () => {};
  return listen<OverlayMode>("overlay-mode", (event) => handler(event.payload));
}

export async function onOverlayVisibility(
  handler: (visible: boolean) => void,
): Promise<() => void> {
  const listen = tauri?.event?.listen;
  if (!listen) return () => {};
  return listen<boolean>("overlay-visibility", (event) => handler(event.payload));
}

export async function onLocaleChanged(
  handler: (locale: string | null) => void,
): Promise<() => void> {
  const listen = tauri?.event?.listen;
  if (!listen) return () => {};
  return listen<string | null>("locale-changed", (event) => handler(event.payload));
}
