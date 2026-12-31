import { expect, it } from "vitest";
import {
  applyParagraphs,
  editSource,
  paragraphs,
  readDocument,
  sourceView,
} from "./markdown-document";

it("preserves BOM, mixed line endings and the final newline around an edit", () => {
  const raw = "\uFEFF# 🖋\r\n\nÉté.\rFin.\n";
  expect(readDocument(new TextEncoder().encode(raw))).toBe(raw);
  expect(editSource(raw, sourceView(raw).replace("Été.", "Hiver.\nEncore."))).toBe(
    "\uFEFF# 🖋\r\n\nHiver.\r\nEncore.\rFin.\n",
  );
  expect(editSource(raw, sourceView(raw))).toBe(raw);
  expect(editSource("", "Note")).toBe("Note");
  expect(editSource("Note", "")).toBe("");
});

it("does not merge CR and LF across a removed span", () => {
  expect(sourceView(editSource("a\rX\nb", "a\n\nb"))).toBe("a\n\nb");
  expect(sourceView(editSource("\uFEFFa\rX\nb", "a\n\nb"))).toBe("a\n\nb");
  expect(sourceView(editSource("a\rX\nb", "a\nY\nb"))).toBe("a\nY\nb");
});

it("rejects malformed or binary input", () => {
  expect(() => readDocument(new Uint8Array([0xff]))).toThrow();
  expect(() => readDocument(new Uint8Array([0]))).toThrow();
});

it("splices multiple edits into their original positions and refuses structural changes", () => {
  const raw = "\uFEFFÉté.\r\n\r\n```{python}\nÉté.\n```\n\nÉté.";
  const doc = paragraphs(raw);
  const [a, b] = doc.blocks;
  expect(
    applyParagraphs(
      doc,
      new Map([
        [a.start, "Un."],
        [b.start, "Deux."],
      ]),
    ),
  ).toBe("\uFEFFUn.\r\n\r\n```{python}\nÉté.\n```\n\nDeux.");
  expect(applyParagraphs(doc, new Map([[a.start, "::: note"]]))).toBeNull();
});
