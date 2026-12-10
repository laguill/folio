import { expect, test } from "@playwright/test";

test("walking skeleton loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Handwriting that lands in your vault.",
  );
});
