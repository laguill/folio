import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

async function openEditor(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Page menu" }).click();
  await page.getByRole("button", { name: "Markdown editor" }).click();
  return page.getByRole("dialog", { name: "Markdown editor" });
}

test("edit Quarto prose, retain inert blocks and download exact bytes", async ({ page }) => {
  const editor = await openEditor(page);
  const input = "\uFEFF---\r\ntitle: Lab\r\n---\r\n\r\nÉté.\r\n\r\n```{python}\r\nÉté.\r\n```\r\n";
  await editor.locator("input").setInputFiles({
    name: "Lab.qmd",
    mimeType: "text/plain",
    buffer: Buffer.from(input),
  });
  await expect(editor.locator("strong")).toHaveText("Lab.qmd");
  await editor.getByRole("button", { name: "Visual" }).click();
  await expect(editor.getByRole("textbox")).toHaveCount(1);
  await editor.getByRole("textbox").fill("Hiver.");
  await editor.getByRole("button", { name: "Source" }).click();
  await expect(editor.getByRole("textbox")).toHaveValue(/Hiver\./);
  const download = page.waitForEvent("download");
  await editor.getByRole("button", { name: "Save a copy" }).click();
  const copy = await download;
  expect(copy.suggestedFilename()).toBe("Lab-copy.qmd");
  expect(await readFile(await copy.path(), "utf8")).toBe(input.replace("Été.", "Hiver."));
  await editor.getByRole("button", { name: "Close" }).click();
  await editor.getByRole("button", { name: "Discard changes" }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByLabel("Ink page")).toBeVisible();
});

test("preserve the draft on Escape and refuse invalid visual edits", async ({ page }) => {
  const editor = await openEditor(page);
  await editor.getByRole("textbox").fill("Hello.");
  await editor.getByRole("button", { name: "Visual" }).click();
  await editor.getByRole("textbox").fill("- List item");
  await editor.getByRole("button", { name: "Source" }).click();
  await expect(editor.locator("footer")).toContainText("plain line");
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Keep editing" }).click();
  await expect(editor.getByRole("textbox")).toHaveValue("- List item");
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Discard changes" }).click();
  await expect(editor).toHaveCount(0);
});

test("reopen the editor when a second native Escape closes the dialog", async ({ page }) => {
  const editor = await openEditor(page);
  await editor.getByRole("textbox").fill("Draft.");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("textbox")).toHaveValue("Draft.");
});
