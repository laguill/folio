import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FolioError, LOCALE_STORAGE_KEY, loadPreferences } from "../folio";
import { i18n, resolveLocale } from "../i18n";
import { renderStatus, type StatusMessage } from "../status";
import {
  type ExportResult,
  exportAnnotations,
  getOverlayInfo,
  hideOverlay,
  loadAnnotationSession,
  type OverlayInfo,
  type OverlayMode,
  onLocaleChanged,
  onOverlayMode,
  overlayAvailable,
  pickExportPath,
  saveAnnotationSession,
  setAnnotationPersistence,
  setCaptureExclusion,
  setOverlayMode,
} from "./bridge";
import { AnnotationCanvas, OVERLAY_DEFAULT_INK } from "./canvas";
import type { HistorySnapshot } from "./history";

const COLORS = [
  { id: "red", value: "#dc2626" },
  { id: "orange", value: "#ea580c" },
  { id: "green", value: "#15803d" },
  { id: "blue", value: "#2563eb" },
  { id: "violet", value: "#7c3aed" },
  { id: "pink", value: "#db2777" },
  { id: "white", value: "#ffffff" },
  { id: "black", value: "#1b1725" },
] as const;

const EMPTY_SNAPSHOT: HistorySnapshot = {
  strokes: [],
  strokeCount: 0,
  canUndo: false,
  canRedo: false,
};

const FALLBACK_INFO: OverlayInfo = {
  visible: true,
  mode: "drawing",
  persist: false,
  excludeFromCapture: false,
  captureExclusionSupported: false,
  platform: "web",
  shortcuts: { showHide: "Ctrl+Shift+A", toggleMode: "Ctrl+Shift+D" },
  shortcutErrors: [],
};

function errorStatus(error: unknown): StatusMessage {
  if (error instanceof FolioError) {
    return { kind: "key", key: error.messageKey };
  }
  return { kind: "raw", text: error instanceof Error ? error.message : String(error) };
}

export function OverlayApp() {
  const { t } = useTranslation();
  const canvasElement = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<AnnotationCanvas | null>(null);
  const persistRef = useRef(false);
  const localeEventReceived = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const [snapshot, setSnapshot] = useState<HistorySnapshot>(EMPTY_SNAPSHOT);
  const [mode, setMode] = useState<OverlayMode>("drawing");
  const [info, setInfo] = useState<OverlayInfo>(FALLBACK_INFO);
  const [persist, setPersist] = useState(false);
  const [persistenceBusy, setPersistenceBusy] = useState(false);
  const [excludeFromCapture, setExcludeFromCapture] = useState(false);
  const [color, setColor] = useState(OVERLAY_DEFAULT_INK);
  const [status, setStatus] = useState<StatusMessage>({
    kind: "key",
    key: "overlay.status.initial",
  });

  const persistSnapshot = useCallback(() => {
    if (!persistRef.current || !canvas.current) return;
    const session = canvas.current.toSession();
    saveQueue.current = saveQueue.current
      .then(async () => {
        if (!persistRef.current) return;
        await saveAnnotationSession(session);
      })
      .catch((error: unknown) => {
        setStatus(errorStatus(error));
      });
  }, []);

  useEffect(() => {
    const element = canvasElement.current;
    if (!element) return;
    const surface = new AnnotationCanvas(element, (next) => {
      setSnapshot(next);
      persistSnapshot();
    });
    canvas.current = surface;
    setSnapshot(surface.snapshot());
    let disposed = false;
    const unlisteners: (() => void)[] = [];

    function applyLocale(saved: string | null | undefined) {
      const locale = resolveLocale(
        saved,
        typeof navigator === "undefined" ? undefined : navigator.languages,
      );
      if (locale !== i18n.resolvedLanguage) {
        void i18n.changeLanguage(locale);
      }
    }

    void loadPreferences()
      .then((preferences) => {
        if (!disposed && !localeEventReceived.current) applyLocale(preferences.locale);
      })
      .catch(() => {
        // The system language remains a safe fallback.
      });

    void onLocaleChanged((locale) => {
      localeEventReceived.current = true;
      if (!disposed) applyLocale(locale);
    })
      .then((unlisten) => {
        if (disposed) unlisten();
        else unlisteners.push(unlisten);
      })
      .catch(() => {});

    function storage(event: StorageEvent) {
      if (event.key !== LOCALE_STORAGE_KEY) return;
      localeEventReceived.current = true;
      applyLocale(event.newValue);
    }
    window.addEventListener("storage", storage);

    void getOverlayInfo()
      .then(async (current) => {
        if (disposed) return;
        setInfo(current);
        setMode(current.mode);
        surface.setMode(current.mode);
        setPersist(current.persist);
        setExcludeFromCapture(current.excludeFromCapture);
        if (current.shortcutErrors.length > 0) {
          setStatus({
            kind: "key",
            key: "overlay.status.shortcutUnavailable",
            values: { errors: current.shortcutErrors.join("; ") },
          });
        }
        if (!current.persist) {
          persistRef.current = false;
          return;
        }
        try {
          const session = await loadAnnotationSession();
          if (disposed) return;
          if (session) surface.loadSession(session);
        } catch (error) {
          if (!disposed) setStatus(errorStatus(error));
        } finally {
          if (!disposed) persistRef.current = true;
        }
      })
      .catch((error: unknown) => {
        if (!disposed) setStatus(errorStatus(error));
      });

    void onOverlayMode((next) => {
      if (disposed) return;
      setMode(next);
      surface.setMode(next);
      setStatus({
        kind: "key",
        key: next === "drawing" ? "overlay.status.drawing" : "overlay.status.clickThrough",
      });
    })
      .then((unlisten) => {
        if (disposed) unlisten();
        else unlisteners.push(unlisten);
      })
      .catch(() => {});

    function keydown(event: KeyboardEvent) {
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (command && key === "z") {
        event.preventDefault();
        if (event.shiftKey) surface.redo();
        else surface.undo();
      } else if (command && key === "y") {
        event.preventDefault();
        surface.redo();
      } else if (key === "escape" && overlayAvailable) {
        event.preventDefault();
        void hideOverlay().catch((error: unknown) => setStatus(errorStatus(error)));
      }
    }

    window.addEventListener("keydown", keydown);
    return () => {
      disposed = true;
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("storage", storage);
      for (const unlisten of unlisteners) unlisten();
      surface.destroy();
      canvas.current = null;
    };
  }, [persistSnapshot]);

  function chooseColor(value: string) {
    setColor(value);
    canvas.current?.setColor(value);
  }

  async function toggleMode() {
    const next: OverlayMode = mode === "drawing" ? "click-through" : "drawing";
    const statusKey = next === "drawing" ? "overlay.status.drawing" : "overlay.status.clickThrough";
    if (!overlayAvailable) {
      setMode(next);
      canvas.current?.setMode(next);
      setStatus({ kind: "key", key: statusKey });
      return;
    }
    try {
      await setOverlayMode(next);
      setMode(next);
      canvas.current?.setMode(next);
      setStatus({ kind: "key", key: statusKey });
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  async function togglePersistence() {
    if (persistenceBusy) return;
    const next = !persistRef.current;
    const previous = persistRef.current;
    setPersistenceBusy(true);
    if (!next) persistRef.current = false;
    try {
      if (!next) await saveQueue.current;
      const preferences = await setAnnotationPersistence(
        next,
        next ? (canvas.current?.toSession() ?? null) : null,
      );
      persistRef.current = preferences.annotations.persist;
      setPersist(preferences.annotations.persist);
      setExcludeFromCapture(preferences.annotations.excludeFromCapture);
      setStatus({
        kind: "key",
        key: preferences.annotations.persist
          ? "overlay.status.restored"
          : "overlay.status.temporary",
      });
      if (preferences.annotations.persist) persistSnapshot();
    } catch (error) {
      persistRef.current = previous;
      setPersist(previous);
      setStatus(errorStatus(error));
      if (previous) persistSnapshot();
    } finally {
      setPersistenceBusy(false);
    }
  }

  async function toggleCaptureExclusion() {
    const next = !excludeFromCapture;
    try {
      await setCaptureExclusion(next);
      setExcludeFromCapture(next);
      setStatus({
        kind: "key",
        key: next ? "overlay.status.captureExcluded" : "overlay.status.recordable",
      });
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  async function exportNow() {
    const surface = canvas.current;
    if (!surface || surface.snapshot().strokeCount === 0) return;
    try {
      const path = await pickExportPath(t("dialogs.exportAnnotations"), t("dialogs.pngImage"));
      if (!path) return;
      const result: ExportResult = await exportAnnotations(
        path,
        surface.toPngDataUrl(),
        surface.toSession(),
      );
      setStatus({
        kind: "key",
        key: "overlay.status.exported",
        values: { pngPath: result.pngPath, jsonPath: result.jsonPath },
      });
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  function clear() {
    if (canvas.current?.clear()) {
      setStatus({ kind: "key", key: "overlay.status.cleared" });
    }
  }

  const drawing = mode === "drawing";

  return (
    <main className="overlay-root">
      <canvas ref={canvasElement} className="overlay-canvas" aria-label={t("overlay.canvas")} />
      <div className="overlay-toolbar" role="toolbar" aria-label={t("overlay.toolbar")}>
        <div className="overlay-group">
          <button
            type="button"
            aria-pressed={!drawing}
            title={t("overlay.toggleModeHint", { shortcut: info.shortcuts.toggleMode })}
            onClick={() => void toggleMode()}
          >
            {drawing ? t("overlay.drawingMode") : t("overlay.clickThroughMode")}
          </button>
          <span className="overlay-hint">{info.shortcuts.toggleMode}</span>
        </div>
        <div className="overlay-group">
          <button
            type="button"
            aria-label={t("overlay.undo")}
            title={t("overlay.undoHint")}
            disabled={!snapshot.canUndo}
            onClick={() => canvas.current?.undo()}
          >
            {t("overlay.undo")}
          </button>
          <button
            type="button"
            aria-label={t("overlay.redo")}
            title={t("overlay.redoHint")}
            disabled={!snapshot.canRedo}
            onClick={() => canvas.current?.redo()}
          >
            {t("overlay.redo")}
          </button>
          <button
            type="button"
            aria-label={t("overlay.clear")}
            disabled={snapshot.strokeCount === 0}
            onClick={clear}
          >
            {t("overlay.clearShort")}
          </button>
        </div>
        <fieldset className="overlay-group overlay-swatches" aria-label={t("overlay.ink")}>
          {COLORS.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              className="overlay-swatch"
              style={{ backgroundColor: swatch.value }}
              aria-label={t(`colors.${swatch.id}`)}
              aria-pressed={color === swatch.value}
              title={t(`colors.${swatch.id}`)}
              onClick={() => chooseColor(swatch.value)}
            />
          ))}
          <input
            className="overlay-color"
            type="color"
            aria-label={t("overlay.customColor")}
            value={color}
            onChange={(event) => chooseColor(event.target.value)}
          />
        </fieldset>
        <div className="overlay-group">
          <label className="overlay-check" title={t("overlay.persistHint")}>
            <input
              type="checkbox"
              aria-label={t("overlay.persist")}
              checked={persist}
              disabled={persistenceBusy}
              onChange={() => void togglePersistence()}
            />
            {t("overlay.persist")}
          </label>
          <label
            className="overlay-check"
            title={
              info.captureExclusionSupported
                ? t("overlay.excludeSupportedHint")
                : t("overlay.excludeUnsupportedHint")
            }
          >
            <input
              type="checkbox"
              aria-label={t("overlay.exclude")}
              checked={excludeFromCapture}
              disabled={!info.captureExclusionSupported}
              onChange={() => void toggleCaptureExclusion()}
            />
            {t("overlay.exclude")}
          </label>
        </div>
        <div className="overlay-group">
          <button
            type="button"
            disabled={snapshot.strokeCount === 0 || !overlayAvailable}
            onClick={() => void exportNow()}
          >
            {t("overlay.export")}
          </button>
          <button type="button" onClick={() => void hideOverlay()} disabled={!overlayAvailable}>
            {t("overlay.hide")}
          </button>
        </div>
      </div>
      <p className="overlay-status" role="status">
        {overlayAvailable ? renderStatus(status, t) : t("overlay.status.desktopOnly")}
      </p>
    </main>
  );
}
