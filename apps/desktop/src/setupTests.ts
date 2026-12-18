import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { i18n } from "./i18n";

// Node 26 defines a global localStorage that stays undefined without --localstorage-file,
// which makes Vitest's jsdom environment skip copying the window's implementation.
const jsdom = (globalThis as { jsdom?: { window: { localStorage: Storage } } }).jsdom;
if (jsdom) {
  Object.defineProperty(globalThis, "localStorage", {
    value: jsdom.window.localStorage,
    configurable: true,
  });
}

afterEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage("en");
});
