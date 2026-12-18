import { expect, test } from "@playwright/test";

test("the drawing tools load and shape mode is optional", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("toolbar", { name: "Drawing tools" })).toBeVisible();
  await expect(page.getByLabel("Ink page")).toBeVisible();
  await expect(page.getByRole("button", { name: "Updates" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Annotate screen" })).toBeDisabled();

  const toggle = page.getByRole("button", { name: "Shapes: off" });
  const shape = page.getByRole("combobox", { name: "Shape" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(shape).toBeDisabled();

  await toggle.click();
  await expect(page.getByRole("button", { name: "Shapes: on" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(shape).toBeEnabled();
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
