import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALE_STORAGE_KEY, loadPreferences, saveLocale } from "./folio";

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("locale preferences", () => {
  it("defaults to no saved locale in the web preview", async () => {
    await expect(loadPreferences()).resolves.toEqual({ defaultFolder: null, locale: null });
  });

  it("persists the locale in localStorage in the web preview", async () => {
    await expect(saveLocale("fr")).resolves.toEqual({ defaultFolder: null, locale: "fr" });
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("fr");
    await expect(loadPreferences()).resolves.toEqual({ defaultFolder: null, locale: "fr" });
  });

  it("uses the Tauri preference commands on desktop", async () => {
    const invoke = vi
      .fn()
      .mockResolvedValueOnce({ defaultFolder: "D:\\Notes", locale: "fr" })
      .mockResolvedValueOnce({ defaultFolder: "D:\\Notes", locale: "en" });
    const emit = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("__TAURI__", { core: { invoke }, event: { emit } });
    vi.resetModules();

    const desktop = await import("./folio");
    await expect(desktop.loadPreferences()).resolves.toEqual({
      defaultFolder: "D:\\Notes",
      locale: "fr",
    });
    expect(invoke).toHaveBeenNthCalledWith(1, "load_preferences");

    await expect(desktop.saveLocale("en")).resolves.toEqual({
      defaultFolder: "D:\\Notes",
      locale: "en",
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "set_locale", { locale: "en" });

    await desktop.emitLocaleChanged("fr");
    expect(emit).toHaveBeenCalledWith("locale-changed", "fr");
  });
});
