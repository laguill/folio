import { isDesktop, loadPage, notebookIndex, type Page, savePage } from "./folio";
import { PAPER_THEMES, type PaperStyle } from "./paper-theme";

export type Leaf = { id: string; title: string; style?: PaperStyle; zoom?: number };
export type Book = { title: string; pages: Leaf[] };
export type Catalog = { version: 1; books: Book[]; active: string };
export function initialCatalog(title: string, page: string): Catalog {
  return { version: 1, active: "root", books: [{ title, pages: [{ id: "root", title: page }] }] };
}
export function decodeCatalog(text: string): Catalog {
  const c: Catalog = JSON.parse(text);
  const ids = new Set<string>();
  if (c.version !== 1 || !Array.isArray(c.books)) throw Error("Unsupported notebook list");
  for (const b of c.books) {
    if (typeof b.title !== "string" || !Array.isArray(b.pages) || !b.pages.length)
      throw Error("Invalid notebook");
    for (const p of b.pages) {
      if (
        typeof p.title !== "string" ||
        typeof p.id !== "string" ||
        !/^(root|[a-f0-9]{32})$/.test(p.id) ||
        ids.has(p.id)
      )
        throw Error("Invalid page ID");
      if (
        p.style !== undefined &&
        (!p.style ||
          typeof p.style !== "object" ||
          typeof p.style.theme !== "string" ||
          !Object.hasOwn(PAPER_THEMES, p.style.theme) ||
          typeof p.style.tone !== "string")
      )
        throw Error("Invalid paper");
      if (p.zoom !== undefined && (!Number.isFinite(p.zoom) || p.zoom < 0.25 || p.zoom > 4))
        throw Error("Invalid zoom");
      ids.add(p.id);
    }
  }
  if (!ids.has(c.active) || !ids.has("root")) throw Error("Missing notebook page");
  return c;
}
export function current(c: Catalog) {
  const book = c.books.find((b) => b.pages.some((p) => p.id === c.active));
  if (!book) throw Error("Missing notebook");
  const index = book.pages.findIndex((p) => p.id === c.active);
  return { book, index, leaf: book.pages[index] };
}
export function createLeaf(c: Catalog, title: string, bookIndex?: number) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  const p = { id, title };
  if (bookIndex === undefined) c.books.push({ title, pages: [{ id, title: "1" }] });
  else c.books[bookIndex].pages.push(p);
  c.active = id;
}

/** One store per working folder. The original page remains at the folder root. */
export class Library {
  private memory = new Map<string, Page>();
  private root = "";
  private expected: string | null = null;
  constructor(readonly folder: string | null) {}
  async init(fallback: Catalog) {
    const [root, text] = await notebookIndex(this.folder);
    this.root = root;
    this.expected = text;
    return text === null ? fallback : decodeCatalog(text);
  }
  path(id: string) {
    return id === "root" ? this.folder : `${this.root}/${id}`;
  }
  async commit(c: Catalog) {
    const data = JSON.stringify(c);
    if (isDesktop && data !== this.expected) await notebookIndex(this.folder, this.expected, data);
    this.expected = data;
  }
  async save(id: string, page: Page) {
    if (isDesktop) return savePage(page, this.path(id));
    this.memory.set(id, page);
    return "";
  }
  async load(id: string) {
    const result = isDesktop ? await loadPage(this.path(id)) : this.memory.get(id);
    if (result) return result;
    if (id !== "root") throw Error("Missing page file");
    return null;
  }
}
