import { expect, it } from "vitest";
import { editableParagraphs } from "./markdown-blocks";

const encode = (text: string) => new TextEncoder().encode(text);
const prose = (text: string) => editableParagraphs(encode(text)).map((p) => p.text);

it("maps repeated text after a BOM, Unicode and mixed line endings", () => {
  const bytes = encode("\uFEFF# 🖋️\r\n\r\nÉcrire ici.\n\nÉcrire ici.");
  const blocks = editableParagraphs(bytes);
  expect(blocks).toHaveLength(2);
  expect(blocks[0].end).toBeLessThan(blocks[1].start);
  for (const { start, end } of blocks) {
    expect(new TextDecoder().decode(bytes.slice(start, end))).toBe("Écrire ici.");
  }
});

it("keeps YAML, nested divs, comments, math and cell examples opaque", () => {
  const text = [
    "---\ntitle: Lab\n\nHidden\n\n---",
    ":::: {.outer}",
    "::: {.nested}",
    "Hidden",
    "```{python}\n::::\n```",
    ":::",
    "Still hidden",
    "::::",
    "%%",
    "Hidden",
    "%%",
    "$$",
    "Hidden",
    "$$",
    "Visible.",
  ].join("\n\n");
  expect(prose(text)).toEqual(["Visible."]);
});

it("skips non-prose, nested and formatted paragraphs", () => {
  expect(
    prose(
      [
        "# Heading",
        "- Item",
        "> Quote",
        "    Code",
        "[[Link]]",
        "![[Image]]",
        "**Bold**",
        "<script>\nHello\n</script>",
        "Two\nlines",
        "A | B\n---|---\n1 | 2",
        "L’été à Paris en 2026.",
      ].join("\n\n"),
    ),
  ).toEqual(["L’été à Paris en 2026."]);
});

it("fails closed on malformed input and unfinished blocks", () => {
  expect(editableParagraphs(new Uint8Array([0xff]))).toEqual([]);
  for (const opener of ["---", "::: {.unknown}", "~~~", "%%", "$$"]) {
    expect(prose(`${opener}\n\nDo not edit.`)).toEqual([]);
  }
});

it("keeps adjacent comments and math spans closed to visual edits", () => {
  for (const marker of ["%%", "$$"]) {
    const input = [marker, "Hidden", `${marker} gap ${marker}`, "Still hidden", marker, "Visible."];
    expect(prose(input.join("\n\n"))).toEqual(["Visible."]);
  }
});

it("falls back to source for a raw HTML container spanning Markdown blocks", () => {
  expect(prose("<div>\n\nHidden\n\n</div>")).toEqual([]);
  expect(prose("```html\n<div>\n```\n\nVisible.")).toEqual(["Visible."]);
});
