import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnnotationSession } from "../annotation-format";
import { i18n } from "../i18n";
import type { OverlayInfo, OverlayMode } from "./bridge";

const mocks = vi.hoisted(() => ({
  getOverlayInfo: vi.fn(),
  loadAnnotationSession: vi.fn(),
  saveAnnotationSession: vi.fn(),
  setAnnotationPersistence: vi.fn(),
  setCaptureExclusion: vi.fn(),
  setOverlayMode: vi.fn(),
  exportAnnotations: vi.fn(),
  pickExportPath: vi.fn(),
  hideOverlay: vi.fn(),
  onOverlayMode: vi.fn(),
  onLocaleChanged: vi.fn(),
  modeHandler: null as null | ((mode: OverlayMode) => void),
}));

vi.mock("./bridge", () => ({
  overlayAvailable: true,
  getOverlayInfo: mocks.getOverlayInfo,
  loadAnnotationSession: mocks.loadAnnotationSession,
  saveAnnotationSession: mocks.saveAnnotationSession,
  setAnnotationPersistence: mocks.setAnnotationPersistence,
  setCaptureExclusion: mocks.setCaptureExclusion,
  setOverlayMode: mocks.setOverlayMode,
  exportAnnotations: mocks.exportAnnotations,
  pickExportPath: mocks.pickExportPath,
  hideOverlay: mocks.hideOverlay,
  onOverlayMode: mocks.onOverlayMode,
  onLocaleChanged: mocks.onLocaleChanged,
}));

import { OverlayApp } from "./OverlayApp";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function info(overrides: Partial<OverlayInfo> = {}): OverlayInfo {
  return {
    visible: true,
    mode: "drawing",
    persist: false,
    excludeFromCapture: false,
    captureExclusionSupported: false,
    platform: "linux",
    shortcuts: { showHide: "Ctrl+Shift+A", toggleMode: "Ctrl+Shift+D" },
    shortcutErrors: [],
    ...overrides,
  };
}

function session(): AnnotationSession {
  return {
    format: "folio.annotations/1",
    version: 1,
    width: 500,
    height: 400,
    strokes: [
      {
        color: "#dc2626",
        points: [
          { x: 1, y: 2, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 1 },
          { x: 3, y: 4, pressure: 0.5, tilt_x: 0, tilt_y: 0, time_us: 2 },
        ],
      },
    ],
  };
}

function fakeContext(): CanvasRenderingContext2D {
  return {
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillStyle: "",
    strokeStyle: "",
    lineCap: "butt",
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(fakeContext());
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 500,
    bottom: 400,
    width: 500,
    height: 400,
    toJSON: () => ({}),
  });
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AAAA");
  mocks.getOverlayInfo.mockResolvedValue(info());
  mocks.loadAnnotationSession.mockResolvedValue(null);
  mocks.saveAnnotationSession.mockResolvedValue(true);
  mocks.setAnnotationPersistence.mockResolvedValue({
    defaultFolder: null,
    annotations: { persist: true, excludeFromCapture: false },
  });
  mocks.setCaptureExclusion.mockResolvedValue(undefined);
  mocks.setOverlayMode.mockResolvedValue(undefined);
  mocks.exportAnnotations.mockResolvedValue({
    pngPath: "/tmp/sketchnote.png",
    jsonPath: "/tmp/sketchnote.json",
  });
  mocks.pickExportPath.mockResolvedValue("/tmp/sketchnote.png");
  mocks.hideOverlay.mockResolvedValue(false);
  mocks.onOverlayMode.mockImplementation(async (handler: (mode: OverlayMode) => void) => {
    mocks.modeHandler = handler;
    return () => {};
  });
  mocks.onLocaleChanged.mockResolvedValue(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("OverlayApp", () => {
  it("starts in drawing mode and keeps annotations ephemeral", async () => {
    render(<OverlayApp />);

    expect(await screen.findByRole("button", { name: "Drawing mode" })).toBeInTheDocument();
    expect(screen.getByLabelText("Screen annotation canvas")).toBeInTheDocument();
    expect(screen.getByLabelText("Persist annotations")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Export PNG + JSON" })).toBeDisabled();
    expect(screen.getByLabelText("Exclude from screen capture")).toBeDisabled();
    expect(mocks.loadAnnotationSession).not.toHaveBeenCalled();
  });

  it("renders the overlay and its status in French", async () => {
    localStorage.setItem("folio.locale", "fr");
    await i18n.changeLanguage("fr");
    render(<OverlayApp />);

    expect(await screen.findByRole("button", { name: "Mode dessin" })).toBeInTheDocument();
    expect(
      screen.getByRole("toolbar", { name: "Outils d’annotation d’écran" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Conserver les annotations")).not.toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Dessinez sur n’importe quel écran. Les annotations sont temporaires.",
    );
  });

  it("restores a persisted session and clears it as one undoable action", async () => {
    mocks.getOverlayInfo.mockResolvedValue(info({ persist: true }));
    mocks.loadAnnotationSession.mockResolvedValue(session());
    render(<OverlayApp />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Export PNG + JSON" })).toBeEnabled();
    });
    expect(mocks.loadAnnotationSession).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Clear annotations" }));
    expect(screen.getByRole("button", { name: "Export PNG + JSON" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: "Export PNG + JSON" })).toBeEnabled();
    await waitFor(() => expect(mocks.saveAnnotationSession).toHaveBeenCalled());
  });

  it("toggles drawing and click-through through the native command", async () => {
    render(<OverlayApp />);
    const toggle = await screen.findByRole("button", { name: "Drawing mode" });

    fireEvent.click(toggle);
    expect(mocks.setOverlayMode).toHaveBeenCalledWith("click-through");

    act(() => mocks.modeHandler?.("click-through"));
    expect(screen.getByRole("button", { name: "Click-through mode" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("enables persistence and saves the current session", async () => {
    render(<OverlayApp />);
    const persist = await screen.findByLabelText("Persist annotations");

    fireEvent.click(persist);

    await waitFor(() => {
      expect(mocks.setAnnotationPersistence).toHaveBeenCalledWith(true, {
        format: "folio.annotations/1",
        version: 1,
        width: 500,
        height: 400,
        strokes: [],
      });
    });
    expect(persist).toBeChecked();
  });

  it("exports the PNG and JSON session without enabling persistence", async () => {
    mocks.getOverlayInfo.mockResolvedValue(info({ persist: true }));
    mocks.loadAnnotationSession.mockResolvedValue(session());
    render(<OverlayApp />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Export PNG + JSON" })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "Export PNG + JSON" }));

    await waitFor(() => {
      expect(mocks.exportAnnotations).toHaveBeenCalledWith(
        "/tmp/sketchnote.png",
        "data:image/png;base64,AAAA",
        expect.objectContaining({ format: "folio.annotations/1" }),
      );
    });
    expect(mocks.setAnnotationPersistence).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Exported /tmp/sketchnote.png");
  });

  it("enables capture exclusion when Windows supports it", async () => {
    mocks.getOverlayInfo.mockResolvedValue(info({ captureExclusionSupported: true }));
    render(<OverlayApp />);
    const capture = await screen.findByLabelText("Exclude from screen capture");
    expect(capture).toBeEnabled();

    fireEvent.click(capture);

    await waitFor(() => {
      expect(mocks.setCaptureExclusion).toHaveBeenCalledWith(true);
    });
    expect(capture).toBeChecked();
  });

  it("reports shortcut registration failures", async () => {
    mocks.getOverlayInfo.mockResolvedValue(
      info({ shortcutErrors: ["Ctrl+Shift+A: already registered"] }),
    );
    render(<OverlayApp />);

    expect(await screen.findByRole("status")).toHaveTextContent("Ctrl+Shift+A: already registered");
  });
});
