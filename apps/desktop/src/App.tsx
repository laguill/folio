import { useHotkeys } from "@tanstack/react-hotkeys";
import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { NotebookNav } from "./components/notebook-nav";
import { RadialMenu } from "./components/radial-menu";
import { newNote, Sticky } from "./components/sticky";
import { TabletPanel } from "./components/tablet-panel";
import { HoverBorderGradient } from "./components/ui/hover-border-gradient";
import { UpdateCard } from "./components/update-card";
import type { Tool } from "./erase";
import {
  type AvailableUpdate,
  checkForUpdates,
  DEFAULT_INK,
  emitLocaleChanged,
  FolioError,
  guardClose,
  isDesktop,
  loadPreferences,
  newPage,
  onFlatpakUpdate,
  onTabletButton,
  type Page,
  pickFolder,
  type StickyNote,
  saveDefaultFolder,
  saveLocale,
  type UpdateDownloadEvent,
  watchEnabled,
} from "./folio";
import { i18n, isLocale, type Locale, resolveLocale } from "./i18n";
import { type Catalog, current, initialCatalog, Library } from "./notebooks";
import { overlayAvailable, toggleOverlay } from "./overlay/bridge";
import { type PageSize, sizeOfPage } from "./page-size";
import { Paper } from "./paper";
import {
  DEFAULT_PAPER,
  PAPER_THEMES,
  PAPER_TONES,
  type PaperStyle,
  type PaperTheme,
} from "./paper-theme";
import {
  DEFAULT_PRESSURE_SETTINGS,
  PRESSURE_CURVES,
  PRESSURE_PROFILE_IDS,
  type PressureCurve,
  type PressureProfile,
  type PressureSettings,
} from "./pressure";
import type { DrawnShape, ShapeKind } from "./shapes";
import { renderStatus, type StatusMessage } from "./status";
import {
  actionForButton,
  clearEraseHold,
  clearEraseHolds,
  readTabletBindings,
  STYLUS_BUTTON_CODES,
  setEraseHold,
  type TabletAction,
  type TabletBindings,
  tabletButtonCodes,
  tabletButtonId,
  writeTabletBindings,
} from "./tablet-buttons";

const TOOL_ORDER: readonly Tool[] = ["highlighter", "eraser", "pen", "pencil"];
const COLORS = [
  { id: "ink", value: "#1b1725" },
  { id: "red", value: "#dc2626" },
  { id: "orange", value: "#ea580c" },
  { id: "yellow", value: "#facc15" },
  { id: "green", value: "#15803d" },
  { id: "blue", value: "#2563eb" },
  { id: "violet", value: "#7c3aed" },
  { id: "pink", value: "#db2777" },
] as const;

const SHAPES: ShapeKind[] = [
  "auto",
  "rectangle",
  "square",
  "diamond",
  "parallelogram",
  "hexagon",
  "ellipse",
  "circle",
  "triangle",
  "star",
  "line",
  "arrow",
];

function errorStatus(error: unknown): StatusMessage {
  if (error instanceof FolioError) {
    return { kind: "key", key: error.messageKey };
  }
  return { kind: "raw", text: error instanceof Error ? error.message : String(error) };
}

const MarkdownEditor = lazy(() => import("./components/markdown-editor"));

export function App() {
  const [editingDocument, setEditingDocument] = useState(false);
  const editorClose = useRef<(() => void) | null>(null);
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperRef = useRef<Paper | null>(null);
  const localeTouchedRef = useRef(false);
  const [status, setStatus] = useState<StatusMessage>({ kind: "key", key: "status.blank" });
  const [color, setColor] = useState(DEFAULT_INK);
  const [shapeMode, setShapeMode] = useState(false);
  const [shape, setShape] = useState<ShapeKind>("auto");
  const [folder, setFolder] = useState<string | null>(null);
  const [defaultFolder, setDefaultFolder] = useState<string | null>(null);
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const activeTool = useRef<Tool>("pen");
  const activeColor = useRef(DEFAULT_INK);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const [radial, setRadial] = useState<{ x: number; y: number } | null>(null);
  const [feedback, setFeedback] = useState("");
  const feedbackTimer = useRef<number | undefined>(undefined);
  const [bare, setBare] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [catalog, setCatalog] = useState(() => initialCatalog("Velka", t("header.pageName")));
  const { book, index, leaf } = current(catalog);
  const library = useRef(new Library(null));
  const locked = useRef(false);
  const failedSave = useRef(-1);
  const [ready, setReady] = useState(!isDesktop);
  const [unavailable, setUnavailable] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [inks, setInks] = useState(false);
  const grip = useRef<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState<{ left: number; top: number } | undefined>();
  useEffect(() => {
    const reset = () => setOffset(undefined);
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);
  const revision = useRef(0);
  const [zoom, setZoom] = useState(1);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [focusedNote, setFocusedNote] = useState<string | null>(null);
  const [noteEpoch, setNoteEpoch] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [paper, setPaper] = useState<PaperStyle>(readPaperStyle());
  const [pageSize, setPageSizeState] = useState<PageSize>(readPageSize());
  const [pressure, setPressure] = useState<PressureSettings>(readPressureSettings());
  const [tabletBindings, setTabletBindings] = useState<TabletBindings>(readTabletBindings);
  const [tabletPanelOpen, setTabletPanelOpen] = useState(false);
  const [bindingsSaved, setBindingsSaved] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tabletDetected, setTabletDetected] = useState<number[]>([]);
  const [lastTabletButton, setLastTabletButton] = useState<number | null>(null);
  const tabletBindingsRef = useRef(tabletBindings);
  const tabletPanelOpenRef = useRef(tabletPanelOpen);
  const runTabletActionRef = useRef<(action: TabletAction) => void>(() => {});
  tabletBindingsRef.current = tabletBindings;
  tabletPanelOpenRef.current = tabletPanelOpen;

  const initialize = useEffectEvent(loadLibrary);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const paper = new Paper(
      canvas,
      (recognized: DrawnShape | null) => {
        setStatus(
          recognized
            ? { kind: "shape", shape: recognized }
            : { kind: "key", key: "status.freehandKept" },
        );
      },
      () => {
        revision.current++;
        setDirty(true);
        setCanUndo(paperRef.current?.canUndo() ?? false);
      },
      setZoom,
      setNotes,
    );
    paper.setPaperStyle(readPaperStyle());
    paper.setPageSize(readPageSize());
    paper.setPressureSettings(readPressureSettings());
    paper.setBindings(tabletBindingsRef.current);
    paperRef.current = paper;
    void watchEnabled().then((enabled) => {
      if (enabled) setStatus({ kind: "key", key: "status.watch" });
    });
    void loadPreferences()
      .then(async (preferences) => {
        if (paperRef.current !== paper) return;
        setDefaultFolder(preferences.defaultFolder);
        if (isDesktop) await initialize(preferences.defaultFolder, paper);
        if (localeTouchedRef.current) return;
        const locale = resolveLocale(
          preferences.locale,
          typeof navigator === "undefined" ? undefined : navigator.languages,
        );
        if (locale !== i18n.resolvedLanguage) {
          void i18n.changeLanguage(locale);
        }
      })
      .catch((error: unknown) => {
        if (paperRef.current !== paper) return;
        setUnavailable(true);
        setStatus(errorStatus(error));
      });
    return () => {
      paper.destroy();
      paperRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | null = null;
    const track = (event: PointerEvent) => {
      if (event.pointerType !== "touch") pointer.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener("pointermove", track, true);
    window.addEventListener("pointerdown", track, true);
    const release = () => {
      setRadial(null);
      clearEraseHolds();
      paperRef.current?.clearStylusButtons();
    };
    window.addEventListener("blur", release);
    void onTabletButton((button) => {
      if (!active) return;
      const stylus = STYLUS_BUTTON_CODES.some((code) => code === button.code);
      if (!button.pressed) {
        clearEraseHold(button.code);
        if (stylus) paperRef.current?.stylusButton(button.code, false);
        return;
      }
      if (!document.hasFocus()) return;
      setLastTabletButton(button.code);
      setTabletDetected((codes) => (codes.includes(button.code) ? codes : [...codes, button.code]));
      if (tabletPanelOpenRef.current || document.querySelector("dialog[open]:not(.radial)")) return;
      if (stylus) paperRef.current?.stylusButton(button.code, true);
      const action = actionForButton(tabletBindingsRef.current, button.code);
      if (action === "eraseHold") {
        setEraseHold(button.code, button.pressed);
        return;
      }
      runTabletActionRef.current(action);
    })
      .then((stop) => {
        if (active) unlisten = stop;
        else stop();
      })
      .catch(() => {});
    return () => {
      active = false;
      window.removeEventListener("pointermove", track, true);
      window.removeEventListener("pointerdown", track, true);
      window.clearTimeout(feedbackTimer.current);
      unlisten?.();
      window.removeEventListener("blur", release);
      release();
    };
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    let stop: (() => void) | undefined;
    void onFlatpakUpdate((state) => {
      if (!active) return;
      const messages = {
        checking: "actions.checking",
        installed: "update.flatpakReady",
        current: "status.upToDate",
        failed: "errors.flatpakUpdate",
      } as const;
      if (Object.hasOwn(messages, state)) setStatus({ kind: "key", key: messages[state] });
    })
      .then((unlisten) => {
        if (!active) {
          unlisten?.();
          return null;
        }
        stop = unlisten;
        return import.meta.env.PROD ? checkForUpdates() : null;
      })
      .then((available) => {
        if (!active || !available || available === "flatpak") return;
        setUpdate(available);
        setStatus({
          kind: "key",
          key: "status.updateAvailable",
          values: { version: available.version },
        });
      })
      .catch((error: unknown) => {
        if (active && error instanceof FolioError) setStatus(errorStatus(error));
      });
    return () => {
      active = false;
      stop?.();
    };
  }, []);

  function display(store: Library, next: Catalog, data: Page | null) {
    const surface = paperRef.current;
    if (!surface) return;
    const { leaf } = current(next);
    library.current = store;
    setFolder(store.folder);
    surface.setFolder(store.path(leaf.id));
    const size = data ? sizeOfPage(data.width, data.height) : readPageSize();
    const style = leaf.style ?? readPaperStyle();
    setPageSizeState(size);
    setPaper(style);
    surface.setPage(data ?? newPage(1, 1));
    surface.setPageSize(size);
    surface.setPaperStyle(style);
    surface.setZoom(leaf.zoom ?? 1);
    const shell = canvasRef.current?.parentElement?.parentElement;
    if (shell) {
      shell.scrollTop = 0;
      shell.scrollLeft = 0;
    }
    revision.current++;
    setCatalog(next);
    setFocusedNote(null);
    setNoteEpoch((e) => e + 1);
    setDirty(false);
    setCanUndo(false);
    setReady(true);
    setUnavailable(false);
    setStatus({ kind: "key", key: "status.opened", values: { count: data?.strokes.length ?? 0 } });
  }

  async function loadLibrary(folder: string | null, surface: Paper) {
    const store = new Library(folder);
    const next = await store.init(initialCatalog("Velka", t("header.pageName")));
    const data = await store.load(next.active);
    if (surface === paperRef.current) display(store, next, data);
  }

  async function transaction(work: () => Promise<void>, recover = false) {
    if (locked.current || (!ready && !recover) || paperRef.current?.busy()) return false;
    locked.current = true;
    const started = revision.current;
    try {
      await work();
      return true;
    } catch (error) {
      failedSave.current = started;
      setStatus(errorStatus(error));
      return false;
    } finally {
      locked.current = false;
    }
  }

  async function navigate(next: Catalog, create = false, automatic = false) {
    return transaction(async () => {
      const surface = paperRef.current;
      if (!surface) return;
      const before = revision.current;
      const store = library.current;
      const old = next.books.flatMap((b) => b.pages).find((p) => p.id === leaf.id);
      if (!old) return;
      old.style = paper;
      old.zoom = zoom;
      const snapshot = surface.toPage();
      const path =
        dirty || (!automatic && next.active === leaf.id) ? await store.save(leaf.id, snapshot) : "";
      const switching = next.active !== leaf.id;
      const target = current(next).leaf;
      let data: Page | null = null;
      if (create) {
        target.style = paper;
        data = newPage(snapshot.width, snapshot.height);
        await store.save(target.id, data);
      } else if (switching) data = await store.load(target.id);
      await store.commit(next);
      if (before !== revision.current || surface.busy()) {
        const restored = { ...next, active: leaf.id };
        await store.commit(restored);
        setCatalog(restored);
        return;
      }
      if (switching) display(store, next, data);
      else {
        setCatalog(next);
        setDirty(false);
        if (path) setStatus({ kind: "key", key: "status.saved", values: { path } });
      }
      if (!automatic) setDrawer(false);
    });
  }
  function turn(delta: number) {
    const target = book.pages[index + delta];
    if (target) void navigate({ ...structuredClone(catalog), active: target.id });
  }
  async function save() {
    const before = revision.current;
    return (
      (await navigate(structuredClone(catalog))) &&
      revision.current === before &&
      !paperRef.current?.busy()
    );
  }
  const canClose = useEffectEvent(async () => {
    if (editingDocument) {
      editorClose.current?.();
      return false;
    }
    if (locked.current || paperRef.current?.busy()) return false;
    if (!dirty) return true;
    setBare(false);
    return save();
  });
  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    void guardClose(async () => !active || canClose())
      .then((unlisten) => {
        if (active) stop = unlisten;
        else unlisten?.();
      })
      .catch((error) => setStatus(errorStatus(error)));
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  const autosave = useEffectEvent(() => {
    if (dirty && ready && failedSave.current !== revision.current)
      void navigate(structuredClone(catalog), false, true);
  });
  useEffect(() => {
    if (!isDesktop) return;
    const timer = setInterval(autosave, 1200);
    return () => clearInterval(timer);
  }, []);

  function addNote() {
    if (!ready || !canvasRef.current) return;
    const note = newNote(canvasRef.current, zoom, notes.length, radial);
    setFocusedNote(note.id);
    paperRef.current?.updateNotes([...notes, note]);
  }

  function chooseTool(next: Tool) {
    activeTool.current = next;
    if (next !== "pen" && shapeMode) {
      setShapeMode(false);
      paperRef.current?.setShapeMode(false);
    }
    setTool(next);
    paperRef.current?.setTool(next);
  }

  function undo() {
    const paper = paperRef.current;
    if (!paper) return;
    if (!paper.undo()) return;
    setNoteEpoch((epoch) => epoch + 1);
    setDirty(true);
    setCanUndo(paper.canUndo());
    setStatus({ kind: "key", key: "status.undo" });
  }

  function toggleBare() {
    setMenu(false);
    setDrawer(false);
    setInks(false);
    setSettingsOpen(false);
    setTabletPanelOpen(false);
    setBare((value) => !value);
  }

  async function annotateScreen() {
    try {
      await toggleOverlay();
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  function open() {
    setMenu(false);
    setDrawer(true);
  }

  function chooseColor(value: string) {
    activeColor.current = value;
    setColor(value);
    paperRef.current?.setColor(value);
  }

  function toggleShapes() {
    const enabled = !shapeMode;
    if (enabled) chooseTool("pen");
    setShapeMode(enabled);
    paperRef.current?.setShapeMode(enabled);
    setStatus({ kind: "key", key: enabled ? "status.shapeMode" : "status.freehand" });
  }

  function chooseShape(value: ShapeKind) {
    if (!shapeMode) toggleShapes();
    else chooseTool("pen");
    setShape(value);
    paperRef.current?.setShape(value);
  }

  async function chooseSessionFolder() {
    try {
      const selected = await pickFolder(t("dialogs.workingFolder"));
      if (!selected) return;
      await switchFolder(selected, false);
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  async function chooseDefaultFolder() {
    try {
      const selected = await pickFolder(t("dialogs.defaultFolder"));
      if (!selected) return;
      await switchFolder(selected, true);
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  async function switchFolder(selected: string, persist: boolean) {
    await transaction(async () => {
      const surface = paperRef.current;
      if (!surface) return;
      setReady(false);
      try {
        if (ready) {
          const next = structuredClone(catalog);
          Object.assign(current(next).leaf, { style: paper, zoom });
          if (dirty) await library.current.save(leaf.id, surface.toPage());
          await library.current.commit(next);
          setCatalog(next);
        }
        await loadLibrary(selected, surface);
        if (persist) setDefaultFolder((await saveDefaultFolder(selected)).defaultFolder);
      } finally {
        if (ready) setReady(true);
      }
    }, unavailable);
  }
  async function changeLocale(locale: Locale) {
    localeTouchedRef.current = true;
    await i18n.changeLanguage(locale);
    void emitLocaleChanged(locale);
    try {
      await saveLocale(locale);
    } catch (error) {
      setStatus(errorStatus(error));
    }
  }

  async function checkUpdates() {
    setUpdateChecking(true);
    try {
      const available = await checkForUpdates();
      if (available === "flatpak") return;
      if (!available) {
        setStatus({ kind: "key", key: "status.upToDate" });
        return;
      }
      setUpdate(available);
      setStatus({
        kind: "key",
        key: "status.updateAvailable",
        values: { version: available.version },
      });
    } catch (error) {
      setStatus(errorStatus(error));
    } finally {
      setUpdateChecking(false);
    }
  }

  async function installUpdate() {
    if (!update || locked.current || paperRef.current?.busy() || (dirty && !(await save()))) return;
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
      setStatus({ kind: "key", key: "status.installed", values: { version: update.version } });
    } catch (error) {
      setStatus(errorStatus(error));
      setUpdateBusy(false);
      setUpdateProgress(null);
    }
  }

  function choosePageSize(next: PageSize) {
    if (!ready || paperRef.current?.busy()) return;
    revision.current++;
    setDirty(true);
    setPageSizeState(next);
    paperRef.current?.setPageSize(next);
    writePageSize(next);
  }

  function choosePaper(next: PaperStyle) {
    if (!ready) return;
    revision.current++;
    setDirty(true);
    setPaper(next);
    paperRef.current?.setPaperStyle(next);
    writePaperStyle(next);
  }

  function choosePressure(next: PressureSettings) {
    setPressure(next);
    paperRef.current?.setPressureSettings(next);
    writePressureSettings(next);
  }

  function toggleTabletPanel() {
    setSettingsOpen(false);
    setLastTabletButton(null);
    clearEraseHolds();
    paperRef.current?.clearStylusButtons();
    setTabletPanelOpen(!tabletPanelOpen);
  }

  function applyBindings(next: TabletBindings) {
    setTabletBindings(next);
    paperRef.current?.setBindings(next);
    setBindingsSaved(writeTabletBindings(next));
    clearEraseHolds();
  }

  function showFeedback(text: string) {
    window.clearTimeout(feedbackTimer.current);
    setFeedback(text);
    feedbackTimer.current = window.setTimeout(() => setFeedback(""), 900);
  }

  function runTabletAction(action: TabletAction) {
    if (!ready || editingDocument) return;
    if (action === "radial") {
      setSettingsOpen(false);
      setFeedback("");
      setRadial((current) =>
        current
          ? null
          : (pointer.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }),
      );
      return;
    }
    if (action !== "cycleColor" && action !== "cycleTool" && action !== "none") setRadial(null);
    switch (action) {
      case "cycleTool": {
        const next = TOOL_ORDER[(TOOL_ORDER.indexOf(activeTool.current) + 1) % TOOL_ORDER.length];
        chooseTool(next);
        showFeedback(t(`palette.${next}`));
        break;
      }
      case "cycleColor": {
        const index = COLORS.findIndex((swatch) => swatch.value === activeColor.current);
        const next = COLORS[(index + 1) % COLORS.length];
        chooseColor(next.value);
        showFeedback(t(`colors.${next.id}`));
        break;
      }
      case "note":
        addNote();
        break;
      case "previousPage":
        turn(-1);
        break;
      case "nextPage":
        turn(1);
        break;
      case "fitPage":
        paperRef.current?.fitPage();
        break;
      case "zoomIn":
        paperRef.current?.setZoom(zoom * 1.25);
        break;
      case "zoomOut":
        paperRef.current?.setZoom(zoom / 1.25);
        break;
      case "resetZoom":
        paperRef.current?.setZoom(1);
        break;
      case "undo":
        undo();
        break;
      case "pen":
      case "highlighter":
      case "pencil":
      case "eraser":
        chooseTool(action);
        break;
      case "focus":
        toggleBare();
        break;
      case "shapes":
        toggleShapes();
        break;
      case "save":
        void save();
        break;
      case "open":
        void open();
        break;
      case "annotate":
        void annotateScreen();
        break;
      default:
        break;
    }
  }

  runTabletActionRef.current = runTabletAction;

  function tabletButtonLabel(code: number): string {
    if (code === 0x14b) return t("tablet.buttons.stylus1");
    if (code === 0x14c) return t("tablet.buttons.stylus2");
    if (code >= 0x100 && code <= 0x107) {
      return t("tablet.buttons.key", { number: code - 0x100 + 1 });
    }
    return t("tablet.buttons.unknown", { code: tabletButtonId(code) });
  }

  const buttonCodes = tabletButtonCodes([
    ...tabletDetected,
    ...Object.keys(tabletBindings)
      .filter((id) => /^0x[0-9a-f]+$/.test(id))
      .map(Number),
  ]);
  function hint(action: TabletAction, text: string) {
    return [
      text,
      ...buttonCodes
        .filter((code) => actionForButton(tabletBindings, code) === action)
        .map(tabletButtonLabel),
    ].join(" · ");
  }

  useHotkeys(
    [
      { hotkey: "Mod+S", callback: () => void save() },
      { hotkey: "Mod+O", callback: () => void open() },
      { hotkey: "Mod+Z", callback: undo },
      { hotkey: "PageUp", callback: () => turn(-1) },
      { hotkey: "PageDown", callback: () => turn(1) },
      {
        hotkey: "Escape",
        callback: () => {
          setBare(false);
          setDrawer(false);
          setMenu(false);
          setInks(false);
          setSettingsOpen(false);
          setTabletPanelOpen(false);
        },
      },
      { hotkey: "F", callback: toggleBare },
      { hotkey: "P", callback: () => chooseTool("pen") },
      { hotkey: "E", callback: () => chooseTool("eraser") },
    ],
    { preventDefault: true, enabled: !tabletPanelOpen && !radial && !editingDocument },
  );

  const locale: Locale = isLocale(i18n.resolvedLanguage) ? i18n.resolvedLanguage : "en";
  const folderLabel = folder ?? t("folders.app");
  const defaultLabel = defaultFolder
    ? t("folders.defaultLabel", { folder: defaultFolder })
    : t("folders.noDefault");

  return (
    <main className={bare ? "app app--bare" : "app"}>
      {editingDocument && (
        <Suspense fallback={<span role="status">Markdown…</span>}>
          <MarkdownEditor requestClose={editorClose} close={() => setEditingDocument(false)} />
        </Suspense>
      )}
      {radial && (
        <RadialMenu
          at={radial}
          tool={tool}
          color={color}
          shapes={shapeMode}
          select={runTabletAction}
          close={() => setRadial(null)}
        />
      )}
      {feedback && !radial && (
        <div className="tool-feedback" aria-live="polite">
          <span className="radial-swatch" style={{ backgroundColor: color }} />
          {feedback}
        </div>
      )}
      <NotebookNav
        catalog={catalog}
        drawer={drawer}
        navigate={navigate}
        turn={turn}
        toggle={(v) => {
          setDrawer(v);
          setMenu(false);
          setInks(false);
        }}
      />
      <button
        className="page-menu"
        type="button"
        aria-label={t("library.menu")}
        aria-expanded={menu}
        title={`${book.title} / ${leaf.title} · ${dirty ? t("header.unsaved") : t("header.saved")}`}
        onClick={() => {
          setMenu(!menu);
          setInks(false);
          setDrawer(false);
        }}
      >
        {dirty ? "• " : ""}
        {leaf.title} ▾
      </button>
      <button
        type="button"
        className="focus-page"
        onClick={toggleBare}
        aria-label={t("actions.focus")}
        title={t("actions.focusHint")}
        aria-pressed={bare}
      >
        ⛶
      </button>
      {(menu || inks) && (
        <div className={inks ? "page-options ink-options" : "page-options"}>
          {menu && (
            <div className="actions">
              <button
                type="button"
                disabled={updateBusy}
                onClick={() => {
                  setMenu(false);
                  setEditingDocument(true);
                }}
              >
                {t("markdown.title")}
              </button>
              <button
                type="button"
                onClick={() => void annotateScreen()}
                disabled={!overlayAvailable}
                title={t("actions.annotateHint", { shortcut: "Ctrl+Shift+A" })}
              >
                {t("actions.annotate")}
              </button>
              <select
                aria-label={t("language.label")}
                title={t("language.label")}
                value={locale}
                onChange={(event) => void changeLocale(event.target.value as Locale)}
              >
                <option value="en">{t("language.english")}</option>
                <option value="fr">{t("language.french")}</option>
              </select>
              <button type="button" onClick={open} disabled={!isDesktop}>
                {t("actions.open")}
              </button>
              <HoverBorderGradient
                className="primary-action__label"
                containerClassName="primary-action"
                onClick={save}
                disabled={!isDesktop}
              >
                {t("actions.save")}
              </HoverBorderGradient>
              <button
                type="button"
                onClick={checkUpdates}
                disabled={!isDesktop || updateChecking}
                title={t("actions.updatesHint")}
              >
                {updateChecking ? t("actions.checking") : t("actions.updates")}
              </button>
            </div>
          )}
          {inks ? (
            <div className="tool-group">
              <span className="tool-label" id="ink-label">
                {t("toolbar.ink")}
              </span>
              <fieldset className="swatches" aria-labelledby="ink-label">
                {COLORS.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    className="swatch"
                    style={{ backgroundColor: swatch.value }}
                    aria-label={t(`colors.${swatch.id}`)}
                    aria-pressed={color === swatch.value}
                    title={t(`colors.${swatch.id}`)}
                    onClick={() => {
                      chooseColor(swatch.value);
                      setInks(false);
                    }}
                  />
                ))}
                <input
                  className="color-picker"
                  type="color"
                  aria-label={t("toolbar.customColor")}
                  title={t("toolbar.customColor")}
                  value={color}
                  onChange={(event) => chooseColor(event.target.value)}
                />
              </fieldset>
            </div>
          ) : (
            <>
              <div className="tool-group">
                <button
                  type="button"
                  aria-pressed={shapeMode}
                  title={t("toolbar.shapeHint")}
                  onClick={toggleShapes}
                >
                  {t("toolbar.shapes", {
                    state: shapeMode ? t("toolbar.on") : t("toolbar.off"),
                  })}
                </button>
                <select
                  aria-label={t("toolbar.shape")}
                  value={shape}
                  onChange={(event) => chooseShape(event.target.value as ShapeKind)}
                >
                  {SHAPES.map((item) => (
                    <option key={item} value={item}>
                      {t(`shapes.${item}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="tool-group">
                <span className="tool-label" id="page-label">
                  {t("page.label")}
                </span>
                <select
                  aria-labelledby="page-label"
                  value={pageSize}
                  onChange={(event) => choosePageSize(event.target.value as PageSize)}
                >
                  <option value="a4">{t("page.a4")}</option>
                  <option value="a5">{t("page.a5")}</option>
                  <option value="infinite">{t("page.infinite")}</option>
                </select>
              </div>
              <div className="tool-group">
                <span className="tool-label" id="paper-label">
                  {t("paper.label")}
                </span>
                <select
                  aria-labelledby="paper-label"
                  value={paper.theme}
                  onChange={(event) =>
                    choosePaper({ ...paper, theme: event.target.value as PaperTheme })
                  }
                >
                  {(Object.keys(PAPER_THEMES) as PaperTheme[]).map((theme) => (
                    <option key={theme} value={theme}>
                      {t(`paper.${theme}`)}
                    </option>
                  ))}
                </select>
                <fieldset className="swatches" aria-label={t("paper.tone")}>
                  {PAPER_TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      className="swatch"
                      style={{ backgroundColor: tone.value }}
                      aria-label={t(`paper.tones.${tone.id}`)}
                      aria-pressed={paper.tone === tone.value}
                      title={t(`paper.tones.${tone.id}`)}
                      onClick={() => choosePaper({ ...paper, tone: tone.value })}
                    />
                  ))}
                  <input
                    className="color-picker"
                    type="color"
                    aria-label={t("paper.tone")}
                    title={t("paper.tone")}
                    value={paper.tone}
                    onChange={(event) => choosePaper({ ...paper, tone: event.target.value })}
                  />
                </fieldset>
              </div>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={tabletPanelOpen}
                onClick={toggleTabletPanel}
                title={t("tablet.openHint")}
              >
                {t("tablet.open")}
              </button>
              <button
                type="button"
                className="settings-toggle"
                aria-expanded={settingsOpen}
                onClick={() => {
                  setTabletPanelOpen(false);
                  setSettingsOpen(!settingsOpen);
                }}
              >
                {t("palette.settings")}
              </button>
              {settingsOpen && (
                <div className="settings-panel">
                  <div className="tool-group">
                    <span className="tool-label" id="pressure-label">
                      {t("pressure.label")}
                    </span>
                    <select
                      aria-labelledby="pressure-label"
                      value={pressure.profile}
                      onChange={(event) =>
                        choosePressure({
                          ...pressure,
                          profile: event.target.value as PressureProfile,
                        })
                      }
                    >
                      {PRESSURE_PROFILE_IDS.map((profile) => (
                        <option key={profile} value={profile}>
                          {t(`pressure.${profile}`)}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t("pressure.curve")}
                      value={pressure.curve}
                      onChange={(event) =>
                        choosePressure({ ...pressure, curve: event.target.value as PressureCurve })
                      }
                    >
                      {PRESSURE_CURVES.map((curve) => (
                        <option key={curve} value={curve}>
                          {t(`pressure.${curve}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="tool-group folders">
                    <button
                      type="button"
                      onClick={chooseSessionFolder}
                      disabled={!isDesktop}
                      title={t("toolbar.sessionFolderTitle")}
                    >
                      {t("toolbar.sessionFolder")}
                    </button>
                    <button
                      type="button"
                      onClick={chooseDefaultFolder}
                      disabled={!isDesktop}
                      title={t("toolbar.defaultFolderTitle")}
                    >
                      {t("toolbar.defaultFolder")}
                    </button>
                    <span className="folder" title={`${folderLabel}\n${defaultLabel}`}>
                      {folderLabel}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
      {tabletPanelOpen && (
        <TabletPanel
          codes={buttonCodes}
          bindings={tabletBindings}
          last={lastTabletButton}
          label={tabletButtonLabel}
          apply={applyBindings}
          saved={bindingsSaved}
          close={() => setTabletPanelOpen(false)}
        />
      )}
      {update && (
        <UpdateCard
          update={update}
          busy={updateBusy}
          progress={updateProgress}
          onInstall={installUpdate}
          onDismiss={() => setUpdate(null)}
        />
      )}
      <div
        className="workspace"
        inert={!ready || updateBusy}
        onPointerDownCapture={(e) => {
          if ((e.target as Element).closest(".palette,.zoom")) return;
          setDrawer(false);
          setMenu(false);
          setInks(false);
          if (settingsOpen) setSettingsOpen(false);
        }}
      >
        <nav
          className="palette"
          role="toolbar"
          aria-label={t("toolbar.label")}
          style={offset ? { ...offset, transform: "none" } : undefined}
        >
          <button
            type="button"
            className="grip"
            aria-label={t("library.move")}
            title={t("library.move")}
            onKeyDown={(e) => {
              const rect = e.currentTarget.parentElement?.getBoundingClientRect();
              if (!rect) return;
              if (e.key === "Home") {
                setOffset(undefined);
                return;
              }
              const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
              const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
              if (!dx && !dy) return;
              e.preventDefault();
              setOffset({
                left: Math.max(0, Math.min(innerWidth - rect.width, rect.left + dx * 16)),
                top: Math.max(0, Math.min(innerHeight - rect.height, rect.top + dy * 16)),
              });
            }}
            onPointerDown={(e) => {
              const box = e.currentTarget.parentElement?.getBoundingClientRect();
              if (!box) return;
              grip.current = { x: e.clientX - box.left, y: e.clientY - box.top };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const g = grip.current,
                box = e.currentTarget.parentElement;
              if (g && box)
                setOffset({
                  left: Math.max(0, Math.min(innerWidth - box.offsetWidth, e.clientX - g.x)),
                  top: Math.max(0, Math.min(innerHeight - box.offsetHeight, e.clientY - g.y)),
                });
            }}
            onLostPointerCapture={() => {
              grip.current = null;
            }}
            onDoubleClick={() => setOffset(undefined)}
          >
            ⠿
          </button>
          <button
            type="button"
            className="cycle-color"
            onClick={() => {
              setMenu(false);
              setInks(!inks);
            }}
            title={hint("cycleColor", t("palette.colors"))}
            aria-label={t("palette.colors")}
          >
            <span className="radial-swatch" style={{ backgroundColor: color }} />
          </button>
          {(["pen", "pencil", "highlighter", "eraser"] as const).map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={tool === item}
              title={hint(item, t(`palette.${item}`))}
              aria-label={t(`palette.${item}`)}
              onClick={() => {
                setMenu(false);
                setInks(tool === item && !inks);
                chooseTool(item);
              }}
            >
              <ToolIcon name={item} />
            </button>
          ))}
          <button
            type="button"
            className="add-note"
            aria-label={t("palette.note")}
            title={hint("note", t("palette.note"))}
            onClick={addNote}
          >
            <ToolIcon name="note" />
          </button>
          <button
            type="button"
            onClick={undo}
            aria-label={t("palette.undo")}
            disabled={!canUndo}
            title={hint("undo", t("palette.undoHint"))}
          >
            <ToolIcon name="undo" />
          </button>
        </nav>
        <div className="zoom">
          <button
            type="button"
            aria-label={t("tablet.actions.fitPage")}
            title={t("tablet.actions.fitPage")}
            onClick={() => runTabletAction("fitPage")}
          >
            ⊡
          </button>
          <button
            type="button"
            aria-label={t("palette.zoomOut")}
            title={hint("zoomOut", t("palette.zoomOut"))}
            disabled={zoom <= 0.25}
            onClick={() => runTabletAction("zoomOut")}
          >
            −
          </button>
          <button
            type="button"
            title={hint("resetZoom", t("palette.reset"))}
            onClick={() => runTabletAction("resetZoom")}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            aria-label={t("palette.zoomIn")}
            title={hint("zoomIn", t("palette.zoomIn"))}
            disabled={zoom >= 4}
            onClick={() => runTabletAction("zoomIn")}
          >
            +
          </button>
        </div>
        <div className="paper-shell">
          <div className="sheet">
            <canvas
              ref={canvasRef}
              className="paper"
              aria-label={t("toolbar.inkPage")}
              onContextMenu={(e) => {
                e.preventDefault();
                if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === "pen")
                  return;
                setRadial({ x: e.clientX, y: e.clientY });
              }}
            />
            {notes.map((note) => (
              <Sticky
                key={note.id}
                note={note}
                zoom={zoom}
                focus={focusedNote === note.id}
                cancel={noteEpoch}
                change={(next, checkpoint) =>
                  paperRef.current?.updateNotes(
                    notes.map((item) => (item.id === next.id ? next : item)),
                    checkpoint,
                  )
                }
                remove={() =>
                  paperRef.current?.updateNotes(notes.filter((item) => item.id !== note.id))
                }
              />
            ))}
          </div>
        </div>
      </div>
      <p className="status" role="status">
        {isDesktop ? renderStatus(status, t) : t("status.desktopOnly")}
      </p>
    </main>
  );
}

const paths = {
  pen: "M3 21l3-12 8-3 4 4-3 8-12 3 8-8M14 6l3-3 4 4-3 3",
  highlighter: "M14 3l7 7-9 9-7-7zM7 14l-4 5h6l1-2M3 22h17",
  eraser: "M3 13L14 2l8 8-11 11H8l-5-5zM8 8l8 8M10 21h11",
  pencil: "M3 21l1-5L17 3l4 4-13 13zM14 6l4 4",
  note: "M4 3h16v11l-7 7H4zM13 21v-7h7",
  undo: "M9 5l-6 6 6 6M3 11h11q7 0 7 8",
};
function ToolIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const PAPER_STORAGE = "folio.paper.style";

/** Reads the saved sheet style, falling back to the cosy ruled default. */
function readPaperStyle(): PaperStyle {
  try {
    const stored = localStorage.getItem(PAPER_STORAGE);
    if (!stored) return DEFAULT_PAPER;
    const parsed = JSON.parse(stored) as Partial<PaperStyle>;
    const theme = parsed.theme;
    if (!theme || !(theme in PAPER_THEMES)) return DEFAULT_PAPER;
    return { theme, tone: typeof parsed.tone === "string" ? parsed.tone : DEFAULT_PAPER.tone };
  } catch {
    return DEFAULT_PAPER;
  }
}

function writePaperStyle(style: PaperStyle): void {
  try {
    localStorage.setItem(PAPER_STORAGE, JSON.stringify(style));
  } catch {
    // A full or blocked store must not stop drawing.
  }
}

const PAGE_SIZE_STORAGE = "folio.page.size";

function readPageSize(): PageSize {
  try {
    const stored = localStorage.getItem(PAGE_SIZE_STORAGE);
    if (stored === "a4" || stored === "a5" || stored === "infinite") return stored;
  } catch {
    // Fall through to the default.
  }
  return "a4";
}

function writePageSize(size: PageSize): void {
  try {
    localStorage.setItem(PAGE_SIZE_STORAGE, size);
  } catch {
    // A full or blocked store must not stop drawing.
  }
}

const PRESSURE_STORAGE = "folio.pressure.settings";

function readPressureSettings(): PressureSettings {
  try {
    const stored = localStorage.getItem(PRESSURE_STORAGE);
    if (!stored) return DEFAULT_PRESSURE_SETTINGS;
    const parsed = JSON.parse(stored) as Partial<PressureSettings>;
    const profile = PRESSURE_PROFILE_IDS.includes(parsed.profile as PressureProfile)
      ? (parsed.profile as PressureProfile)
      : DEFAULT_PRESSURE_SETTINGS.profile;
    const curve = PRESSURE_CURVES.includes(parsed.curve as PressureCurve)
      ? (parsed.curve as PressureCurve)
      : DEFAULT_PRESSURE_SETTINGS.curve;
    return { profile, curve };
  } catch {
    return DEFAULT_PRESSURE_SETTINGS;
  }
}

function writePressureSettings(settings: PressureSettings): void {
  try {
    localStorage.setItem(PRESSURE_STORAGE, JSON.stringify(settings));
  } catch {
    // A full or blocked store must not stop drawing.
  }
}
