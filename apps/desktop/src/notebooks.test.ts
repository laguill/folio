import { describe, expect, it } from "vitest";
import { createLeaf, current, decodeCatalog, initialCatalog } from "./notebooks";

describe("notebook index", () => {
  it.each([false, 0, "", null, []])("rejects malformed paper settings: %j", (style) => {
    const c = initialCatalog("Velka", "Page 1");
    Object.assign(current(c).leaf, { style });
    expect(() => decodeCatalog(JSON.stringify(c))).toThrow();
  });
  it("preserves order and never derives file IDs from titles", () => {
    const c = initialCatalog("Velka", "Page 1");
    createLeaf(c, "../../notes", 0);
    const id = c.active;
    createLeaf(c, "Other book");
    const stored = decodeCatalog(JSON.stringify(c));
    expect(stored.books[0].pages.map((p) => p.id)).toEqual(["root", id]);
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    expect(current(stored).book.title).toBe("Other book");
  });
  it.each(["../escape", "root", "", "a".repeat(33)])("rejects unsafe or repeated IDs: %s", (id) => {
    const c = initialCatalog("Velka", "Page 1");
    c.books[0].pages.push({ id, title: "Another" });
    expect(() => decodeCatalog(JSON.stringify(c))).toThrow();
  });
});
