import { readFile, writeFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

// The selection comes from the experiment protocol, not a Markdown parser.
async function open(page: Page, path: string, selection: string) {
  const original = await readFile(path);
  const text = original.toString("utf8");
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'">
    <textarea aria-label="Source" readonly></textarea>
    <p aria-label="Paragraph" hidden contenteditable="plaintext-only"></p>`);
  const source = page.getByLabel("Source");
  const paragraph = page.getByLabel("Paragraph");
  const start = original.indexOf(selection);
  const end = start + Buffer.byteLength(selection);
  const supported =
    start >= 0 &&
    start === original.lastIndexOf(selection) &&
    /^[\p{L} ,.!?]+$/u.test(selection) &&
    /\r?\n\r?\n$/.test(original.subarray(0, start).toString()) &&
    /^\r?\n\r?\n/.test(original.subarray(end).toString());
  let draft = original;
  async function showSource() {
    await paragraph.evaluate((el) => {
      el.hidden = true;
    });
    await source.evaluate((el: HTMLTextAreaElement, value) => {
      el.value = value;
      el.hidden = false;
    }, draft.toString());
  }
  await showSource();
  return {
    source,
    paragraph,
    async visual() {
      if (!supported || !Buffer.from(text).equals(original)) return false;
      await source.evaluate((el) => {
        el.hidden = true;
      });
      await paragraph.evaluate((el, value) => {
        el.textContent = value;
        el.hidden = false;
      }, draft.subarray(start, draft.length - (original.length - end)).toString());
      return true;
    },
    async back() {
      const value = (await paragraph.textContent()) ?? "";
      if (!/^[\p{L} ,.!?]+$/u.test(value)) throw new Error("Unsupported paragraph edit");
      draft = Buffer.concat([
        original.subarray(0, start),
        Buffer.from(value),
        original.subarray(end),
      ]);
      await showSource();
    },
    async save() {
      if (!(await readFile(path)).equals(original)) return "conflict";
      await writeFile(path, draft);
      return "saved";
    },
  };
}

for (const ext of ["md", "qmd"]) {
  for (const newline of ["\n", "\r\n"]) {
    test(`Bridge.${ext} ${newline.length === 1 ? "LF" : "CRLF"}`, async ({ page }, info) => {
      const roadmap = await readFile("docs/roadmap.md", "utf8");
      const sample = roadmap.replaceAll("\r\n", "\n").split("````markdown\n")[1]?.split("````")[0];
      if (!sample?.endsWith("\n")) throw new Error("Missing roadmap fixture or final newline");
      expect(sample).toContain('raise RuntimeError("unexpected execution")');
      const path = info.outputPath(`Bridge.${ext}`);
      const input = sample.replaceAll("\n", newline);
      const requests: string[] = [];
      page.on("request", (request) => requests.push(request.url()));
      await writeFile(path, input);
      const selection = "Change this sentence.";
      const first = await open(page, path, selection);
      expect(await first.visual()).toBe(true);
      await first.back();
      expect(await first.save()).toBe("saved");
      expect((await readFile(path)).equals(Buffer.from(input))).toBe(true);

      const second = await open(page, path, selection);
      expect(await second.visual()).toBe(true);
      await second.paragraph.press("Home");
      for (let i = 0; i < "Change".length; i++) await page.keyboard.press("Shift+ArrowRight");
      await page.keyboard.type("Edit");
      await second.back();
      expect(await second.save()).toBe("saved");
      const expected = input.replace("Change this sentence.", "Edit this sentence.");
      expect((await readFile(path)).equals(Buffer.from(expected))).toBe(true);

      const unsafe = await open(page, path, "Keep **this** intact.");
      expect(await unsafe.visual()).toBe(false);
      await expect(unsafe.source).toBeVisible();
      expect((await readFile(path)).equals(Buffer.from(expected))).toBe(true);

      const third = await open(page, path, "Edit this sentence.");
      expect(await third.visual()).toBe(true);
      await third.paragraph.fill("Local draft.");
      await third.back();
      const external = `${expected}External edit.${newline}`;
      await writeFile(path, external);
      expect(await third.save()).toBe("conflict");
      expect((await readFile(path)).equals(Buffer.from(external))).toBe(true);
      await expect(third.source).toHaveValue(
        expected.replace("Edit this sentence.", "Local draft.").replaceAll("\r\n", "\n"),
      );
      expect(requests).toEqual([]);
    });
  }
}
