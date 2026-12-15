import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { i18n } from "./i18n";

afterEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage("en");
});
