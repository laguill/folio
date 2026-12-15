import { useEffect, useRef, useState } from "react";
import { BackgroundBeams } from "./components/ui/background-beams";
import { HoverBorderGradient } from "./components/ui/hover-border-gradient";
import { UpdateCard } from "./components/update-card";
import {
  type AvailableUpdate,
  checkForUpdates,
  DEFAULT_INK,
  isDesktop,
  loadPage,
  loadPreferences,
  pickFolder,
  saveDefaultFolder,
  savePage,
  type UpdateDownloadEvent,
  watchEnabled,
} from "./folio";
import { overlayAvailable, toggleOverlay } from "./overlay/bridge";
import { Paper } from "./paper";
import { type DrawnShape, SHAPE_LABELS, type ShapeKind } from "./shapes";

const COLORS = [
  { name: "Ink", value: "#1b1725" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Green", value: "#15803d" },
  { name: "Blue", value: "#2563eb" },
  { name: "Violet", value: "#7c3aed" },
  { name: "Pink", value: "#db2777" },
];

const SHAPES: ShapeKind[] = [
  "auto",
  "rectangle",
  "square",
  "ellipse",
  "circle",
  "triangle",
  "line",
  "arrow",
];

function shapeName(shape: ShapeKind): string {
  return shape === "auto" ? "Automatic" : SHAPE_LABELS[shape];
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperRef = useRef<Paper | null>(null);
  const [status, setStatus] = useState("Blank page. Draw with the stylus.");
  const [color, setColor] = useState(DEFAULT_INK);
  const [shapeMode, setShapeMode] = useState(false);
  const [shape, setShape] = useState<ShapeKind>("auto");
  const [folder, setFolder] = useState<string | null>(null);
  const [defaultFolder, setDefaultFolder] = useState<string | null>(null);
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const paper = new Paper(canvas, (recognized: DrawnShape | null) => {
      setStatus(recognized ? `${SHAPE_LABELS[recognized]} recognised.` : "Freehand stroke kept.");
    });
    paperRef.current = paper;
    void watchEnabled().then((enabled) => {
      if (enabled) setStatus("Watch mode: each stroke is printed and saved.");
    });
    void loadPreferences()
      .then((preferences) => {
        setDefaultFolder(preferences.defaultFolder);
        setFolder(preferences.defaultFolder);
        paper.setFolder(preferences.defaultFolder);
      })
      .catch((error: unknown) => {
        setStatus(error instanceof Error ? error.message : String(error));
      });
    return () => {
      paper.destroy();
      paperRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isDesktop || !import.meta.env.PROD) return;
    void checkForUpdates()
      .then((available) => {
        if (!available) return;
        setUpdate(available);
        setStatus(`Folio ${available.version} is available.`);
      })
      .catch(() => {
        // An offline launch must not interrupt writing.
      });
  }, []);

  async function save() {
    if (!paperRef.current) return;
    try {
      setStatus(`Saved ${await savePage(paperRef.current.toPage(), folder)}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function annotateScreen() {
    try {
      await toggleOverlay();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function open() {
    if (!paperRef.current) return;
    try {
      const page = await loadPage(folder);
      if (!page) {
        setStatus("No saved page yet.");
        return;
      }
      paperRef.current.setPage(page);
      setStatus(`Opened ${page.strokes.length} stroke(s).`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function chooseColor(value: string) {
    setColor(value);
    paperRef.current?.setColor(value);
  }

  function toggleShapes() {
    const enabled = !shapeMode;
    setShapeMode(enabled);
    paperRef.current?.setShapeMode(enabled);
    setStatus(
      enabled
        ? "Shape mode: sketch a square, rectangle, circle, ellipse, triangle, line or arrow."
        : "Freehand drawing.",
    );
  }

  function chooseShape(value: ShapeKind) {
    setShape(value);
    paperRef.current?.setShape(value);
  }

  async function chooseSessionFolder() {
    try {
      const selected = await pickFolder("Choose the working folder");
      if (!selected) return;
      setFolder(selected);
      paperRef.current?.setFolder(selected);
      setStatus(`Working folder: ${selected}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function chooseDefaultFolder() {
    try {
      const selected = await pickFolder("Choose the default folder");
      if (!selected) return;
      const preferences = await saveDefaultFolder(selected);
      setDefaultFolder(preferences.defaultFolder);
      setFolder(preferences.defaultFolder);
      paperRef.current?.setFolder(preferences.defaultFolder);
      setStatus(`Default folder: ${preferences.defaultFolder ?? "app folder"}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function checkUpdates() {
    setUpdateChecking(true);
    try {
      const available = await checkForUpdates();
      if (!available) {
        setStatus("Folio is up to date.");
        return;
      }
      setUpdate(available);
      setStatus(`Folio ${available.version} is available.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setUpdateChecking(false);
    }
  }

  async function installUpdate() {
    if (!update) return;
    setUpdateBusy(true);
    setUpdateProgress(0);
    try {
      let total = 0;
      let downloaded = 0;
      await update.install((event: UpdateDownloadEvent) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total > 0) {
            setUpdateProgress(Math.min(100, Math.round((downloaded / total) * 100)));
          }
        } else {
          setUpdateProgress(100);
        }
      });
      setStatus(`Folio ${update.version} installed. Restarting…`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setUpdateBusy(false);
      setUpdateProgress(null);
    }
  }

  const folderLabel = folder ?? "App folder";
  const defaultLabel = defaultFolder ? `Default: ${defaultFolder}` : "No default folder";

  return (
    <main className="app">
      <header className="bar">
        <BackgroundBeams />
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            F
          </span>
          <div>
            <p className="eyebrow">Folio</p>
            <p className="tagline">Write at the speed of thought</p>
          </div>
        </div>
        <div className="actions">
          <button
            type="button"
            onClick={() => void annotateScreen()}
            disabled={!overlayAvailable}
            title="Draw above other applications (Ctrl+Shift+A)"
          >
            Annotate screen
          </button>
          <button type="button" onClick={open} disabled={!isDesktop}>
            Open
          </button>
          <HoverBorderGradient
            className="primary-action__label"
            containerClassName="primary-action"
            onClick={save}
            disabled={!isDesktop}
          >
            Save
          </HoverBorderGradient>
          <button
            type="button"
            onClick={checkUpdates}
            disabled={!isDesktop || updateChecking}
            title="Check the release feed for a newer Folio"
          >
            {updateChecking ? "Checking…" : "Updates"}
          </button>
        </div>
      </header>
      <div className="toolbar" role="toolbar" aria-label="Drawing tools">
        <div className="tool-group">
          <span className="tool-label" id="ink-label">
            Ink
          </span>
          <fieldset className="swatches" aria-labelledby="ink-label">
            {COLORS.map((swatch) => (
              <button
                key={swatch.value}
                type="button"
                className="swatch"
                style={{ backgroundColor: swatch.value }}
                aria-label={swatch.name}
                aria-pressed={color === swatch.value}
                title={swatch.name}
                onClick={() => chooseColor(swatch.value)}
              />
            ))}
            <input
              className="color-picker"
              type="color"
              aria-label="Custom ink colour"
              title="Custom ink colour"
              value={color}
              onChange={(event) => chooseColor(event.target.value)}
            />
          </fieldset>
        </div>
        <div className="tool-group">
          <button
            type="button"
            aria-pressed={shapeMode}
            title="Replace a freehand sketch by a clean shape on pen-up"
            onClick={toggleShapes}
          >
            Shapes: {shapeMode ? "on" : "off"}
          </button>
          <select
            aria-label="Shape"
            value={shape}
            disabled={!shapeMode}
            onChange={(event) => chooseShape(event.target.value as ShapeKind)}
          >
            {SHAPES.map((item) => (
              <option key={item} value={item}>
                {shapeName(item)}
              </option>
            ))}
          </select>
        </div>
        <div className="tool-group folders">
          <button
            type="button"
            onClick={chooseSessionFolder}
            disabled={!isDesktop}
            title="Choose the folder used by Open and Save for this session"
          >
            Folder…
          </button>
          <button
            type="button"
            onClick={chooseDefaultFolder}
            disabled={!isDesktop}
            title="Choose the folder used on every launch"
          >
            Default folder…
          </button>
          <span className="folder" title={`${folderLabel}\n${defaultLabel}`}>
            {folderLabel}
          </span>
        </div>
      </div>
      {update && (
        <UpdateCard
          update={update}
          busy={updateBusy}
          progress={updateProgress}
          onInstall={installUpdate}
          onDismiss={() => setUpdate(null)}
        />
      )}
      <div className="paper-shell">
        <canvas ref={canvasRef} className="paper" aria-label="Ink page" />
      </div>
      <p className="status" role="status">
        {isDesktop ? status : "Saving and reopening need the desktop app."}
      </p>
    </main>
  );
}
