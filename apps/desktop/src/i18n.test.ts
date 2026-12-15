import { afterEach, describe, expect, it } from "vitest";
import { detectLocale, i18n, isLocale, resolveLocale } from "./i18n";
import en from "./locales/en";
import fr from "./locales/fr";

function keys(value: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === "object"
      ? keys(child as Record<string, unknown>, path)
      : [path];
  });
}

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("locale selection", () => {
  it("uses French for French system tags and English otherwise", () => {
    expect(detectLocale(["fr-FR"])).toBe("fr");
    expect(detectLocale(["fr"])).toBe("fr");
    expect(detectLocale(["en-GB"])).toBe("en");
    expect(detectLocale(["de-DE"])).toBe("en");
    expect(detectLocale(undefined)).toBe("en");
  });

  it("prefers a valid saved locale and ignores an unsupported one", () => {
    expect(resolveLocale("fr", ["en-US"])).toBe("fr");
    expect(resolveLocale("en", ["fr-FR"])).toBe("en");
    expect(resolveLocale("de", ["fr-FR"])).toBe("fr");
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("de")).toBe(false);
  });

  it("keeps the English and French catalogs in exact key parity", () => {
    expect(keys(fr).sort()).toEqual(keys(en).sort());
  });

  it("interpolates, pluralizes and updates the document language", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.t("actions.save")).toBe("Save");
    expect(i18n.t("status.opened", { count: 1 })).toBe("Opened 1 stroke.");
    expect(i18n.t("status.opened", { count: 3 })).toBe("Opened 3 strokes.");
    expect(document.documentElement.lang).toBe("en");

    await i18n.changeLanguage("fr");
    expect(i18n.t("actions.save")).toBe("Enregistrer");
    expect(i18n.t("status.opened", { count: 1 })).toBe("Ouverture : 1 trait.");
    expect(i18n.t("status.opened", { count: 3 })).toBe("Ouverture : 3 traits.");
    expect(document.documentElement.lang).toBe("fr");
  });
});
