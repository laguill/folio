import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpdateDownloadEvent } from "./folio";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("checkForUpdates", () => {
  it("returns null when the feed has no update", async () => {
    const check = vi.fn().mockResolvedValue(null);
    vi.stubGlobal("__TAURI__", {
      core: { invoke: vi.fn() },
      updater: { check },
    });
    vi.resetModules();

    const { checkForUpdates } = await import("./folio");

    await expect(checkForUpdates()).resolves.toBeNull();
    expect(check).toHaveBeenCalledOnce();
  });

  it("routes Flatpak installs to the package manager without running the native installer", async () => {
    const downloadAndInstall = vi.fn();
    vi.stubGlobal("__TAURI__", {
      core: { invoke: vi.fn().mockResolvedValue(true) },
      updater: {
        check: vi.fn().mockResolvedValue({
          version: "0.5.2",
          body: "Flatpak release",
          downloadAndInstall,
        }),
      },
    });
    vi.resetModules();

    const { checkForUpdates } = await import("./folio");
    const update = await checkForUpdates();

    expect(update).toMatchObject({
      version: "0.5.2",
      notes: "Flatpak release",
      managedBy: "flatpak",
    });
    await expect(update?.install(() => {})).rejects.toThrow();
    expect(downloadAndInstall).not.toHaveBeenCalled();
  });

  it("downloads, reports progress and relaunches through the native plugins", async () => {
    const relaunch = vi.fn().mockResolvedValue(undefined);
    const downloadAndInstall = vi.fn(async (onProgress: (event: UpdateDownloadEvent) => void) => {
      onProgress({ event: "Started", data: { contentLength: 3 } });
      onProgress({ event: "Progress", data: { chunkLength: 3 } });
      onProgress({ event: "Finished" });
    });
    vi.stubGlobal("__TAURI__", {
      core: { invoke: vi.fn() },
      updater: {
        check: vi.fn().mockResolvedValue({
          version: "0.2.0",
          body: "Signed update",
          downloadAndInstall,
        }),
      },
      process: { relaunch },
    });
    vi.resetModules();

    const { checkForUpdates } = await import("./folio");
    const update = await checkForUpdates();
    const events: UpdateDownloadEvent[] = [];
    await update?.install((event) => events.push(event));

    expect(update).toMatchObject({ version: "0.2.0", notes: "Signed update" });
    expect(downloadAndInstall).toHaveBeenCalledOnce();
    expect(events.map((event) => event.event)).toEqual(["Started", "Progress", "Finished"]);
    expect(relaunch).toHaveBeenCalledOnce();
  });
});
