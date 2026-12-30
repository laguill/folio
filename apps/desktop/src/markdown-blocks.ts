import MarkdownIt from "markdown-it";

// Parsing HTML tokens keeps HTML blocks opaque. Never call render on this instance.
const parser = new MarkdownIt({ html: true });
const encoder = new TextEncoder();

export type Paragraph = { start: number; end: number; text: string };

export function plainProse(value: string) {
  return (
    value.trim() === value &&
    /^[\p{L}\p{M}\p{N} ,.!?'’“”«»:;()-]+$/u.test(value) &&
    /\p{L}/u.test(value) &&
    !/^(?:\d+[.)]|-)\s/.test(value)
  );
}

// Extra delimiters belong to Obsidian, math and Pandoc fenced divs.
// Ignore examples of delimiters inside Markdown code or HTML blocks.
function opaqueLines(lines: string[], literal: Set<number>) {
  const opaque = new Set<number>();
  const divs: number[] = [];
  let paired = "";
  for (const [i, raw] of lines.entries()) {
    if (literal.has(i)) continue;
    const line = raw.trim();
    if (paired) {
      opaque.add(i);
      if (line.includes(paired)) paired = "";
      continue;
    }
    if (divs.length) opaque.add(i);
    const fence = /^(:{3,})(.*)$/.exec(line);
    if (fence) {
      opaque.add(i);
      if (fence[2].trim()) divs.push(fence[1].length);
      else if (fence[1].length >= (divs.at(-1) ?? 0)) divs.pop();
    } else {
      for (const marker of ["%%", "$$"]) {
        if (line.split(marker).length % 2 === 0) {
          paired = marker;
          opaque.add(i);
          break;
        }
      }
    }
  }
  return opaque;
}

export function editableParagraphs(bytes: Uint8Array): Paragraph[] {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return [];
  }
  if (text.includes("\0")) return [];
  const lines = text.split(/\r\n?|\n/);
  // TextDecoder consumes a leading BOM. Line starts refer to original bytes.
  const starts = [bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0];
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 10 || (bytes[i] === 13 && bytes[i + 1] !== 10)) starts.push(i + 1);
  }
  if (lines[0].trimEnd() === "---") {
    const last = lines.findIndex((line, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(line));
    if (last < 0) return [];
    lines.fill("", 0, last + 1);
  }
  const tokens = parser.parse(lines.join("\n"), {});
  const literal = new Set<number>();
  for (const token of tokens) {
    if (!token.map || !["fence", "code_block", "html_block"].includes(token.type)) continue;
    for (let i = token.map[0]; i < token.map[1]; i++) literal.add(i);
  }
  const opaque = opaqueLines(lines, literal);
  const result: Paragraph[] = [];
  for (const [i, token] of tokens.entries()) {
    if (token.type !== "paragraph_open" || token.level !== 0 || !token.map) continue;
    const [line, after] = token.map;
    if (after !== line + 1 || opaque.has(line)) continue;
    const children = tokens[i + 1]?.children;
    const value = lines[line];
    if (
      children?.length !== 1 ||
      children[0].type !== "text" ||
      children[0].content !== value ||
      !plainProse(value)
    )
      continue;
    const start = starts[line];
    result.push({ start, end: start + encoder.encode(value).length, text: value });
  }
  return result;
}
