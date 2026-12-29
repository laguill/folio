import { expect, test } from "@playwright/test";

test("Flatpak installs via the portal without a terminal or a forced restart", async ({ page }) => {
  await page.addInitScript(() => {
    let report: ((event: { payload: string }) => void) | undefined;
    Object.assign(window, {
      __TAURI__: {
        event: {
          listen: async (name: string, handler: typeof report) => {
            if (name === "flatpak-update") report = handler;
            return () => {
              if (report === handler) report = undefined;
            };
          },
        },
        core: {
          invoke: async (command: string) => {
            if (command === "load_preferences") return { defaultFolder: null, locale: "en" };
            if (command === "notebook_index") return ["pages", null];
            if (command === "load_page") return null;
            if (command === "is_flatpak") return true;
            if (command === "flatpak_update") report?.({ payload: "installed" });
            return false;
          },
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Sticky note" }).click();
  await page.getByRole("button", { name: "Page menu" }).click();
  await page.getByRole("button", { name: "Updates" }).click();
  await expect(page.getByRole("status")).toContainText("next time you open Folio");
  await expect(page.locator("body")).not.toContainText("flatpak update");
  await expect(page.locator("textarea")).toHaveCount(1);
});

test("an unreadable notebook allows recovery through a different folder", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      __TAURI__: {
        dialog: { open: async () => "recovery" },
        core: {
          invoke: async (command: string, args: Record<string, unknown> = {}) => {
            if (command === "load_preferences") return { defaultFolder: "broken", locale: "en" };
            if (command === "notebook_index")
              return ["pages", args.folder === "broken" ? "{}" : null];
            if (command === "load_page") return null;
            return false;
          },
        },
      },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("Unsupported notebook");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Page menu");
  await click("Settings");
  await click("Folder…");
  await expect(page.locator(".workspace")).not.toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await click("Sticky note");
  await expect(page.locator("textarea")).toHaveCount(1);
  const grip = page.getByRole("button", { name: "Move tools" });
  const start = await grip.boundingBox();
  await grip.press("ArrowRight");
  expect((await grip.boundingBox())?.x).toBeCloseTo((start?.x ?? 0) + 16, 0);
});

test("desktop reload restores the active page and a failed save blocks navigation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      __TAURI__: {
        window: {
          getCurrentWindow: () => ({
            onCloseRequested: async (handler: (e: Event) => Promise<void>) => {
              const listener = async () => {
                const event = new Event("request", { cancelable: true });
                await handler(event);
                document.body.dataset.close = event.defaultPrevented ? "blocked" : "allowed";
              };
              window.addEventListener("test-close", listener);
              return () => window.removeEventListener("test-close", listener);
            },
          }),
        },
        core: {
          invoke: async (command: string, args: Record<string, unknown> = {}) => {
            const key = `page:${args.folder}`;
            if (command === "load_preferences") return { defaultFolder: null, locale: "en" };
            if (command === "notebook_index") {
              const old = localStorage.getItem("books");
              if (typeof args.data === "string") {
                if (args.expected !== old) throw Error("Stale catalog");
                localStorage.setItem("books", args.data);
              }
              return ["pages", old];
            }
            if (command === "load_page") return JSON.parse(localStorage.getItem(key) ?? "null");
            if (command === "save_page") {
              if (localStorage.getItem("full")) throw Error("Disk full");
              localStorage.setItem(key, JSON.stringify(args.page));
              return key;
            }
            return false;
          },
        },
      },
    });
  });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Sticky note");
  await page.locator("textarea").fill("Legacy");
  await click("New page");
  await page.locator("dialog input").fill("Next");
  await click("OK");
  await expect(page.locator("textarea")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Page menu" })).toContainText("Next");
  await click("Sticky note");
  await page.evaluate(() => localStorage.setItem("full", "1"));
  await page.locator("textarea").fill("Keep this");
  await click("Previous page");
  await expect(page.getByRole("status")).toContainText("Disk full");
  await page.evaluate(() => window.dispatchEvent(new Event("test-close")));
  await expect(page.locator("body")).toHaveAttribute("data-close", "blocked");
  await expect(page.locator("textarea")).toHaveValue("Keep this");
  await page.evaluate(() => localStorage.removeItem("full"));
  await click("Previous page");
  await expect(page.locator("textarea")).toHaveValue("Legacy");
  await click("Next page");
  await expect(page.locator("textarea")).toHaveValue("Keep this");
  await page.locator("textarea").fill("Final edit");
  await page.evaluate(() => window.dispatchEvent(new Event("test-close")));
  await expect(page.locator("body")).toHaveAttribute("data-close", "allowed");
  await page.reload();
  await expect(page.locator("textarea")).toHaveValue("Final edit");
});

test("pad and stylus assignments listen in the panel and act once after closing", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      __TAURI__: {
        event: {
          listen: async (name: string, handler: (event: { payload: unknown }) => void) => {
            const receive = (event: Event) => handler({ payload: (event as CustomEvent).detail });
            window.addEventListener(name, receive);
            return () => window.removeEventListener(name, receive);
          },
        },
      },
    });
  });
  const press = (code: number) =>
    page.evaluate((code) => {
      for (const pressed of [true, false])
        window.dispatchEvent(
          new CustomEvent("tablet-button", { detail: { code, pressed, time_us: 0 } }),
        );
    }, code);
  await page.goto("/");
  const panel = page.getByRole("button", { name: "Tablet and stylus" });
  await page.getByRole("button", { name: "Page menu" }).click();
  await panel.click();
  await page.getByRole("button", { name: "Notebook preset" }).click();
  await press(332);
  await expect(page.getByText("Last pressed: Stylus button 2")).toBeVisible();
  await expect(page.locator("textarea")).toHaveCount(0);
  await page.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Page menu" }).click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await press(260);
  await expect(page.getByRole("button", { name: "125%" })).toBeVisible();
  await page.mouse.move(600, 380);
  await press(332);
  const ring = page.getByRole("dialog", { name: "Radial menu" });
  await expect(ring).toBeVisible();
  const bounds = await ring.boundingBox();
  if (!bounds) throw new Error("Missing radial menu");
  expect(bounds.x + bounds.width / 2).toBeCloseTo(600, 0);
  expect(bounds.y + bounds.height / 2).toBeCloseTo(380, 0);
  await ring.getByRole("button", { name: "Add sticky note" }).click();
  await expect(ring).toHaveCount(0);
  await expect(page.locator("textarea")).toHaveCount(1);
  await page.mouse.move(2, 2);
  await press(332);
  await expect(ring).toBeInViewport({ ratio: 0.99 });
  await ring.getByRole("button", { name: "Pencil" }).click();
  for (const name of ["Highlighter", "Eraser", "Pen", "Pencil"]) {
    await press(257);
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  await page.getByRole("button", { name: "Colour", exact: true }).click();
  for (const name of ["Red", "Orange", "Yellow", "Green", "Blue", "Violet", "Pink", "Ink"]) {
    await press(258);
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  await press(332);
  await expect(ring).toBeVisible();
  await press(332);
  await expect(ring).toHaveCount(0);
  const latest = page.getByRole("textbox", { name: "Sticky note" }).last();
  await latest.fill("A");
  await press(256);
  await expect(latest).toHaveValue("");
  await latest.fill("B");
  await press(256);
  await expect(latest).toBeVisible();
  await expect(latest).toHaveValue("");
  await press(262);
  await expect(page.getByRole("button", { name: "100%" })).toBeVisible();
  await page.getByRole("button", { name: "Page menu" }).click();
  await panel.click();
  await page.getByRole("combobox", { name: "Stylus button 2" }).selectOption("zoomOut");
  await page.keyboard.press("Escape");
  await press(332);
  await expect(page.getByRole("button", { name: "80%" })).toBeVisible();
  await expect(page.locator("textarea")).toHaveCount(1);
});

test("one highlighter stroke stays translucent when retracing the same area", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Highlighter", exact: true }).click();
  await page.getByRole("button", { name: "Colour", exact: true }).click();
  await page.getByRole("button", { name: "Red", exact: true }).click();
  const sheet = page.getByLabel("Ink page");
  const rect = await sheet.boundingBox();
  if (!rect) throw new Error("Missing paper");
  const pixel = () =>
    sheet.evaluate((canvas) => {
      const ctx = (canvas as HTMLCanvasElement).getContext("2d");
      return Array.from(ctx?.getImageData(100, 80, 1, 1).data ?? []);
    });
  const original = await pixel();
  await page.mouse.move(rect.x + 40, rect.y + 80);
  await page.mouse.down();
  await page.mouse.move(rect.x + 150, rect.y + 80, { steps: 10 });
  await page.mouse.move(rect.x + 45, rect.y + 80, { steps: 10 });
  await page.mouse.up();
  const marked = await pixel();
  expect(Math.abs(marked[1] - (original[1] * 0.65 + 0x26 * 0.35))).toBeLessThan(3);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  expect(await pixel()).toEqual(original);
});

test("the drawing tools load and shape mode is optional", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("toolbar", { name: "Drawing tools" })).toBeVisible();
  await expect(page.getByLabel("Ink page")).toBeVisible();
  await page.getByRole("button", { name: "Page menu" }).click();
  await expect(page.getByRole("button", { name: "Updates" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Annotate screen" })).toBeDisabled();

  const toggle = page.getByRole("button", { name: "Shapes: off" });
  const shape = page.getByRole("combobox", { name: "Shape" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(shape).toBeEnabled();

  await toggle.click();
  await expect(page.getByRole("button", { name: "Shapes: on" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(shape).toBeEnabled();
});

test("notes follow zoom, allow typing and can be restored", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sticky note" }).click();
  const note = page.getByRole("textbox", { name: "Sticky note" });
  await note.pressSequentially("Folio pen");
  await expect(note).toHaveValue("Folio pen");
  const grip = page.getByRole("button", { name: "Move note" });
  const start = await grip.boundingBox();
  if (!start) throw new Error("Missing note handle");
  await page.mouse.move(start.x + 10, start.y + 10);
  await page.mouse.down();
  await page.mouse.move(start.x + 90, start.y + 60, { steps: 5 });
  await page.mouse.up();
  expect((await grip.boundingBox())?.x).toBeCloseTo(start.x + 80, 0);
  const before = await note.boundingBox();
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect((await note.boundingBox())?.width).toBeCloseTo((before?.width ?? 0) * 1.25);
  await page.getByRole("button", { name: "125%" }).click();
  await page.getByRole("button", { name: "Delete note" }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(note).toHaveValue("Folio pen");
});

test("paper-only mode hides the bars and fills the viewport with the page", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Page menu" }).click();
  await page.getByRole("combobox", { name: "Page size" }).selectOption("infinite");

  await page.getByRole("button", { name: "Paper only" }).click();
  await expect(page.getByRole("toolbar", { name: "Drawing tools" })).toBeHidden();

  const box = await page.getByLabel("Ink page").boundingBox();
  expect(box?.width).toBeGreaterThan(1190);
  expect(box?.height).toBeGreaterThan(790);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar", { name: "Drawing tools" })).toBeVisible();
});

test("the language switch is immediate and survives a reload", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Page menu" }).click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("fr");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await expect(page.getByRole("toolbar", { name: "Outils de dessin" })).toBeVisible();
  await expect(page.getByLabel("Page d’encre")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Menu de la page" }).click();
  await expect(page.getByRole("combobox", { name: "Langue" })).toHaveValue("fr");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
});

test("turning pages isolates notes and preserves titles", async ({ page }) => {
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Sticky note");
  await page.locator("textarea").fill("Original");
  await click("New page");
  await page.locator("dialog input").fill("Résumé");
  await click("OK");
  await expect(page.locator("textarea")).toHaveCount(0);
  await click("Previous page");
  await expect(page.locator("textarea")).toHaveValue("Original");
  await click("Notebooks");
  await page.getByRole("searchbox").fill("resume");
  await click("2. Résumé");
  await expect(page.locator("textarea")).toHaveCount(0);
  await page.keyboard.press("PageUp");
  await expect(page.locator("textarea")).toHaveValue("Original");
});

test("the annotation overlay has its own transparent canvas and ephemeral tools", async ({
  page,
}) => {
  await page.goto("/overlay.html");

  await expect(page.getByRole("toolbar", { name: "Screen annotation tools" })).toBeVisible();
  await expect(page.getByLabel("Screen annotation canvas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Drawing mode" })).toBeVisible();
  await expect(page.getByLabel("Persist annotations")).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Export PNG + JSON" })).toBeDisabled();
  await expect(page.getByRole("status")).toHaveText("Screen annotation needs the desktop app.");
});
