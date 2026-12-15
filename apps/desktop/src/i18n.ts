import i18next, { type ParseKeys } from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en";
import fr from "./locales/fr";

export const SUPPORTED_LOCALES = ["en", "fr"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type MessageKey = ParseKeys;

export const resources = {
  en: { translation: en },
  fr: { translation: fr },
} as const;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "fr";
}

/** Maps the primary system language to a supported locale, defaulting to English. */
export function detectLocale(languages: readonly string[] | undefined): Locale {
  const primary = languages?.[0];
  if (!primary) return "en";
  return primary.toLowerCase().split("-")[0] === "fr" ? "fr" : "en";
}

/** A valid saved locale wins over system detection. */
export function resolveLocale(
  saved: string | null | undefined,
  languages: readonly string[] | undefined,
): Locale {
  return isLocale(saved) ? saved : detectLocale(languages);
}

const initialLocale = detectLocale(
  typeof navigator === "undefined" ? undefined : navigator.languages,
);

void i18next.use(initReactI18next).init({
  lng: initialLocale,
  fallbackLng: "en",
  supportedLngs: [...SUPPORTED_LOCALES],
  resources,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

i18next.on("languageChanged", (language) => {
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
  }
});

if (typeof document !== "undefined") {
  document.documentElement.lang = i18next.language;
}

export { i18next as i18n };
