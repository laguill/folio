import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnnotationSession } from "../annotation-format";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function session(): AnnotationSession {
  return {
    format: "folio.annotations/1",
    version: 1,
    width: 100,
    height: 80,
    strokes: [],
  };
}

describe("overlay bridge", () => {
  it("returns browser defaults without a desktop shell", async () => {
    vi.stubGlobal("__TAURI__", undefined);
    vi.resetModules();
    const bridge = await import("./bridge");

    await expect(bridge.getOverlayInfo()).resolves.toMatchObject({
      platform: "web",
      persist: false,
      captureExclusionSupported: false,
    });
    await expect(bridge.loadAnnotationSession()).resolves.toBeNull();
    await expect(bridge.saveAnnotationSession(session())).resolves.toBe(false);
  });

  it("sends overlay commands through the Tauri invoke bridge", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("__TAURI__", { core: { invoke } });
    vi.resetModules();
    const bridge = await import("./bridge");
    const current = session();

    await bridge.setOverlayMode("click-through");
    await bridge.setAnnotationPersistence(true, current);
    await bridge.exportAnnotations("/tmp/note.png", "data:image/png;base64,AAAA", current);

    expect(invoke).toHaveBeenCalledWith("set_overlay_mode", { mode: "click-through" });
    expect(invoke).toHaveBeenCalledWith("set_annotation_persistence", {
      enabled: true,
      session: current,
    });
    expect(invoke).toHaveBeenCalledWith("export_annotations", {
      path: "/tmp/note.png",
      pngDataUrl: "data:image/png;base64,AAAA",
      session: current,
    });
  });

  it("uses the native save dialog for the PNG path", async () => {
    const save = vi.fn().mockResolvedValue("/tmp/chosen.png");
    vi.stubGlobal("__TAURI__", { core: { invoke: vi.fn() }, dialog: { save } });
    vi.resetModules();
    const bridge = await import("./bridge");

    await expect(bridge.pickExportPath("Export annotations", "PNG image")).resolves.toBe(
      "/tmp/chosen.png",
    );
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Export annotations",
        defaultPath: "folio-annotations.png",
        filters: [{ name: "PNG image", extensions: ["png"] }],
      }),
    );
  });

  it("subscribes to mode events and returns the native unlistener", async () => {
    const unlisten = vi.fn();
    const listen = vi.fn().mockImplementation(async (_event, handler) => {
      handler({ payload: "click-through" });
      return unlisten;
    });
    vi.stubGlobal("__TAURI__", { core: { invoke: vi.fn() }, event: { listen } });
    vi.resetModules();
    const bridge = await import("./bridge");
    const modes: string[] = [];

    const stop = await bridge.onOverlayMode((mode) => modes.push(mode));

    expect(listen).toHaveBeenCalledWith("overlay-mode", expect.any(Function));
    expect(modes).toEqual(["click-through"]);
    expect(stop).toBe(unlisten);
  });

  it("subscribes to locale changes from the notebook", async () => {
    const listen = vi.fn().mockImplementation(async (_event, handler) => {
      handler({ payload: "fr" });
      return () => {};
    });
    vi.stubGlobal("__TAURI__", { core: { invoke: vi.fn() }, event: { listen } });
    vi.resetModules();
    const bridge = await import("./bridge");
    const locales: (string | null)[] = [];

    await bridge.onLocaleChanged((locale) => locales.push(locale));

    expect(listen).toHaveBeenCalledWith("locale-changed", expect.any(Function));
    expect(locales).toEqual(["fr"]);
  });
});
