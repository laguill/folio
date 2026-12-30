import { readFile, writeFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

import { editableParagraphs, plainProse } from "../../apps/desktop/src/markdown-blocks";

async function open(page: Page, path: string) {
  const original = await readFile(path);
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'">
    <textarea aria-label="Source" readonly></textarea>
    <main hidden></main>`);
  const source = page.getByLabel("Source");
  const view = page.locator("main");
  const paragraphs = view.getByRole("textbox");
  let draft = original;
  let blocks = editableParagraphs(draft);
  async function showSource() {
    await view.evaluate((el) => {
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
    paragraphs,
    async visual() {
      blocks = editableParagraphs(draft);
      if (!blocks.length) return false;
      await source.evaluate((el) => {
        el.hidden = true;
      });
      let cursor = 0;
      const parts = blocks.map(({ start, end, text }) => {
        const before = draft.toString("utf8", cursor, start);
        cursor = end;
        return { before, text };
      });
      await view.evaluate(
        (el, { parts, tail }) => {
          el.replaceChildren();
          el.style.whiteSpace = "pre-wrap";
          for (const { before, text } of parts) {
            const p = document.createElement("p");
            p.contentEditable = "plaintext-only";
            p.setAttribute("role", "textbox");
            p.textContent = text;
            el.append(before, p);
          }
          el.append(tail);
          el.hidden = false;
        },
        { parts, tail: draft.toString("utf8", cursor) },
      );
      return true;
    },
    async back() {
      const values = await paragraphs.allTextContents();
      if (values.length !== blocks.length || !values.every(plainProse)) {
        throw new Error("Unsupported paragraph edit");
      }
      const chunks: Buffer[] = [];
      let cursor = 0;
      for (const [i, block] of blocks.entries()) {
        chunks.push(draft.subarray(cursor, block.start), Buffer.from(values[i]));
        cursor = block.end;
      }
      const next = Buffer.concat([...chunks, draft.subarray(cursor)]);
      const mapped = editableParagraphs(next);
      if (mapped.length !== values.length || mapped.some((block, i) => block.text !== values[i])) {
        throw new Error("Edit changes Markdown structure");
      }
      draft = next;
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
      const first = await open(page, path);
      expect(await first.visual()).toBe(true);
      await expect(first.paragraphs).toHaveText(["Change this sentence."]);
      await first.back();
      expect(await first.save()).toBe("saved");
      expect((await readFile(path)).equals(Buffer.from(input))).toBe(true);

      const second = await open(page, path);
      expect(await second.visual()).toBe(true);
      await second.paragraphs.press("Home");
      for (let i = 0; i < "Change".length; i++) await page.keyboard.press("Shift+ArrowRight");
      await page.keyboard.type("Edit");
      await second.back();
      expect(await second.save()).toBe("saved");
      const expected = input.replace("Change this sentence.", "Edit this sentence.");
      expect((await readFile(path)).equals(Buffer.from(expected))).toBe(true);

      const third = await open(page, path);
      expect(await third.visual()).toBe(true);
      await third.paragraphs.fill("Local draft.");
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

test("edit only the second duplicate and remap after a length change", async ({ page }, info) => {
  const path = info.outputPath("Copies.qmd");
  const prefix =
    "\uFEFF# Été 🖋\r\n\r\nMême texte.\r\n\r\n```{python}\r\nMême texte.\r\n```\r\n\r\n";
  await writeFile(path, `${prefix}Même texte.\r\n\r\nFin.`);
  const editor = await open(page, path);
  expect(await editor.visual()).toBe(true);
  await expect(editor.paragraphs).toHaveText(["Même texte.", "Même texte.", "Fin."]);
  await editor.paragraphs.nth(1).fill("Nouveau paragraphe.");
  await editor.back();
  await editor.visual();
  await editor.paragraphs.last().fill("Terminé.");
  await editor.back();
  expect(await editor.save()).toBe("saved");
  expect(await readFile(path, "utf8")).toBe(`${prefix}Nouveau paragraphe.\r\n\r\nTerminé.`);
});

test("refuse a structural edit and keep the draft available for correction", async ({
  page,
}, info) => {
  const path = info.outputPath("Prose.md");
  await writeFile(path, "Ordinary text.");
  const editor = await open(page, path);
  expect(await editor.visual()).toBe(true);
  await editor.paragraphs.fill("- List item");
  await expect(editor.back()).rejects.toThrow("Unsupported paragraph edit");
  await expect(editor.paragraphs).toHaveText("- List item");
  expect(await readFile(path, "utf8")).toBe("Ordinary text.");
  await editor.paragraphs.fill("Corrected text.");
  await editor.back();
  expect(await editor.save()).toBe("saved");
  expect(await readFile(path, "utf8")).toBe("Corrected text.");
});

test("keep unsupported documents in source mode", async ({ page }, info) => {
  const path = info.outputPath("Opaque.md");
  const input = "::: {.unknown}\n\nKeep this intact.\n\n:::\n";
  await writeFile(path, input);
  const editor = await open(page, path);
  expect(await editor.visual()).toBe(false);
  await expect(editor.source).toHaveValue(input);
  expect(await readFile(path, "utf8")).toBe(input);
});
