import { expect, test } from "@playwright/test";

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
  await panel.click();
  await page.getByRole("button", { name: "Notebook preset" }).click();
  await press(332);
  await expect(page.getByText("Last pressed: Stylus button 2")).toBeVisible();
  await expect(page.locator("textarea")).toHaveCount(0);
  await page.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await expect(panel).toBeVisible();
  await press(260);
  await expect(page.getByRole("button", { name: "125%" })).toBeVisible();
  await press(332);
  await expect(page.locator("textarea")).toHaveCount(1);
  await press(262);
  await expect(page.getByRole("button", { name: "100%" })).toBeVisible();
  await panel.click();
  await page.getByRole("combobox", { name: "Stylus button 2" }).selectOption("zoomOut");
  await page.keyboard.press("Escape");
  await press(332);
  await expect(page.getByRole("button", { name: "80%" })).toBeVisible();
  await expect(page.locator("textarea")).toHaveCount(1);
});

test("the drawing tools load and shape mode is optional", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("toolbar", { name: "Drawing tools" })).toBeVisible();
  await expect(page.getByLabel("Ink page")).toBeVisible();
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

  await page.getByRole("combobox", { name: "Language" }).selectOption("fr");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await expect(page.getByRole("toolbar", { name: "Outils de dessin" })).toBeVisible();
  await expect(page.getByLabel("Page d’encre")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Langue" })).toHaveValue("fr");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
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
