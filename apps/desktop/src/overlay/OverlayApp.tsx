import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ExportResult,
  exportAnnotations,
  getOverlayInfo,
  hideOverlay,
  loadAnnotationSession,
  type OverlayInfo,
  type OverlayMode,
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
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Green", value: "#15803d" },
  { name: "Blue", value: "#2563eb" },
  { name: "Violet", value: "#7c3aed" },
  { name: "Pink", value: "#db2777" },
  { name: "White", value: "#ffffff" },
  { name: "Black", value: "#1b1725" },
];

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

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function OverlayApp() {
  const canvasElement = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<AnnotationCanvas | null>(null);
  const persistRef = useRef(false);
  const [snapshot, setSnapshot] = useState<HistorySnapshot>(EMPTY_SNAPSHOT);
  const [mode, setMode] = useState<OverlayMode>("drawing");
  const [info, setInfo] = useState<OverlayInfo>(FALLBACK_INFO);
  const [persist, setPersist] = useState(false);
  const [excludeFromCapture, setExcludeFromCapture] = useState(false);
  const [color, setColor] = useState(OVERLAY_DEFAULT_INK);
  const [status, setStatus] = useState("Draw on any screen. Annotations are temporary.");

  const persistSnapshot = useCallback(() => {
    if (!persistRef.current || !canvas.current) return;
    void saveAnnotationSession(canvas.current.toSession()).catch((error: unknown) => {
      setStatus(message(error));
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

    void getOverlayInfo()
      .then(async (current) => {
        if (disposed) return;
        setInfo(current);
        setMode(current.mode);
        surface.setMode(current.mode);
        persistRef.current = current.persist;
        setPersist(current.persist);
        setExcludeFromCapture(current.excludeFromCapture);
        if (current.shortcutErrors.length > 0) {
          setStatus(`Shortcut unavailable: ${current.shortcutErrors.join("; ")}`);
        }
        if (!current.persist) return;
        try {
          const session = await loadAnnotationSession();
          if (!disposed && session) surface.loadSession(session);
        } catch (error) {
          if (!disposed) setStatus(message(error));
        }
      })
      .catch((error: unknown) => {
        if (!disposed) setStatus(message(error));
      });

    void onOverlayMode((next) => {
      if (disposed) return;
      setMode(next);
      surface.setMode(next);
      setStatus(next === "drawing" ? "Drawing mode." : "Click-through mode.");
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
        void hideOverlay().catch((error: unknown) => setStatus(message(error)));
      }
    }

    window.addEventListener("keydown", keydown);
    return () => {
      disposed = true;
      window.removeEventListener("keydown", keydown);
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
    if (!overlayAvailable) {
      setMode(next);
      canvas.current?.setMode(next);
      return;
    }
    try {
      await setOverlayMode(next);
    } catch (error) {
      setStatus(message(error));
    }
  }

  async function togglePersistence() {
    const next = !persistRef.current;
    try {
      const preferences = await setAnnotationPersistence(
        next,
        next ? (canvas.current?.toSession() ?? null) : null,
      );
      persistRef.current = preferences.annotations.persist;
      setPersist(preferences.annotations.persist);
      setExcludeFromCapture(preferences.annotations.excludeFromCapture);
      setStatus(
        preferences.annotations.persist
          ? "Annotations will be restored after a restart."
          : "Annotations are temporary again; the stored session was removed.",
      );
    } catch (error) {
      setStatus(message(error));
    }
  }

  async function toggleCaptureExclusion() {
    const next = !excludeFromCapture;
    try {
      await setCaptureExclusion(next);
      setExcludeFromCapture(next);
      setStatus(
        next
          ? "Windows was asked to omit the overlay from screen capture."
          : "The overlay is recordable again.",
      );
    } catch (error) {
      setStatus(message(error));
    }
  }

  async function exportNow() {
    const surface = canvas.current;
    if (!surface || surface.snapshot().strokeCount === 0) return;
    try {
      const path = await pickExportPath();
      if (!path) return;
      const result: ExportResult = await exportAnnotations(
        path,
        surface.toPngDataUrl(),
        surface.toSession(),
      );
      setStatus(`Exported ${result.pngPath} and ${result.jsonPath}`);
    } catch (error) {
      setStatus(message(error));
    }
  }

  function clear() {
    if (canvas.current?.clear()) {
      setStatus("Annotations cleared. Undo restores them.");
    }
  }

  const drawing = mode === "drawing";

  return (
    <main className="overlay-root">
      <canvas
        ref={canvasElement}
        className="overlay-canvas"
        aria-label="Screen annotation canvas"
      />
      <div className="overlay-toolbar" role="toolbar" aria-label="Screen annotation tools">
        <div className="overlay-group">
          <button
            type="button"
            aria-pressed={!drawing}
            title={`Switch between drawing and click-through (${info.shortcuts.toggleMode})`}
            onClick={() => void toggleMode()}
          >
            {drawing ? "Drawing mode" : "Click-through mode"}
          </button>
          <span className="overlay-hint">{info.shortcuts.toggleMode}</span>
        </div>
        <div className="overlay-group">
          <button
            type="button"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={!snapshot.canUndo}
            onClick={() => canvas.current?.undo()}
          >
            Undo
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!snapshot.canRedo}
            onClick={() => canvas.current?.redo()}
          >
            Redo
          </button>
          <button
            type="button"
            aria-label="Clear annotations"
            disabled={snapshot.strokeCount === 0}
            onClick={clear}
          >
            Clear
          </button>
        </div>
        <fieldset className="overlay-group overlay-swatches" aria-label="Annotation ink">
          {COLORS.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              className="overlay-swatch"
              style={{ backgroundColor: swatch.value }}
              aria-label={swatch.name}
              aria-pressed={color === swatch.value}
              title={swatch.name}
              onClick={() => chooseColor(swatch.value)}
            />
          ))}
          <input
            className="overlay-color"
            type="color"
            aria-label="Custom annotation colour"
            value={color}
            onChange={(event) => chooseColor(event.target.value)}
          />
        </fieldset>
        <div className="overlay-group">
          <label className="overlay-check" title="Restore this session after a restart">
            <input
              type="checkbox"
              aria-label="Persist annotations"
              checked={persist}
              onChange={() => void togglePersistence()}
            />
            Persist
          </label>
          <label
            className="overlay-check"
            title={
              info.captureExclusionSupported
                ? "Ask Windows to omit the overlay from screen capture"
                : "Capture exclusion is only available on Windows"
            }
          >
            <input
              type="checkbox"
              aria-label="Exclude from screen capture"
              checked={excludeFromCapture}
              disabled={!info.captureExclusionSupported}
              onChange={() => void toggleCaptureExclusion()}
            />
            Exclude from capture
          </label>
        </div>
        <div className="overlay-group">
          <button
            type="button"
            disabled={snapshot.strokeCount === 0 || !overlayAvailable}
            onClick={() => void exportNow()}
          >
            Export PNG + JSON
          </button>
          <button type="button" onClick={() => void hideOverlay()} disabled={!overlayAvailable}>
            Hide
          </button>
        </div>
      </div>
      <p className="overlay-status" role="status">
        {overlayAvailable ? status : "Screen annotation needs the desktop app."}
      </p>
    </main>
  );
}
