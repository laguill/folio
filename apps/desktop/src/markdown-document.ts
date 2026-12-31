import { editableParagraphs, type Paragraph, plainProse } from "./markdown-blocks";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function readDocument(bytes: Uint8Array) {
  const text = decoder.decode(bytes);
  if (text.includes("\0")) throw new Error("Binary input");
  return text;
}

export function sourceView(text: string) {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

// Textareas normalize CRLF to LF. Preserve the raw prefix and suffix around each edit.
export function editSource(text: string, value: string) {
  const previous = sourceView(text);
  if (previous === value) return text;
  let start = 0;
  let tail = 0;
  while (previous[start] === value[start]) start++;
  while (
    tail < Math.min(previous.length, value.length) - start &&
    previous.at(-1 - tail) === value.at(-1 - tail)
  )
    tail++;
  const bom = Number(text.startsWith("\uFEFF"));
  function offset(position: number) {
    let raw = bom;
    for (let i = 0; i < position; i++, raw++) {
      if (text[raw] === "\r" && text[raw + 1] === "\n") raw++;
    }
    return raw;
  }
  const newline = text.match(/\r\n?|\n/)?.[0] ?? "\n";
  const replacement = value.slice(start, value.length - tail).replaceAll("\n", newline);
  const join = (left: string, right: string) =>
    left.endsWith("\r") && right.startsWith("\n") ? `${left}\n${right}` : left + right;
  return join(
    join(text.slice(0, offset(start)), replacement),
    text.slice(offset(previous.length - tail)),
  );
}

export function paragraphs(text: string) {
  const bytes = encoder.encode(text);
  let cursor = 0;
  const blocks = editableParagraphs(bytes).map((block) => {
    const before = decoder.decode(bytes.subarray(cursor, block.start));
    cursor = block.end;
    return { ...block, before };
  });
  return { blocks, tail: decoder.decode(bytes.subarray(cursor)) };
}

export function applyParagraphs(
  document: ReturnType<typeof paragraphs>,
  edits: ReadonlyMap<Paragraph["start"], string>,
) {
  const values = document.blocks.map((block) => edits.get(block.start) ?? block.text);
  if (!values.every(plainProse)) return null;
  const text = document.blocks.map((block, i) => block.before + values[i]).join("") + document.tail;
  const mapped = editableParagraphs(encoder.encode(text));
  if (mapped.length !== values.length || mapped.some((block, i) => block.text !== values[i]))
    return null;
  return text;
}
