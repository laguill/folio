import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Catalog, createLeaf, current } from "../notebooks";

export function NotebookNav({
  catalog,
  drawer,
  toggle,
  navigate,
  turn,
}: {
  catalog: Catalog;
  drawer: boolean;
  toggle: (open: boolean) => void;
  navigate: (c: Catalog, create?: boolean) => Promise<boolean>;
  turn: (delta: number) => void;
}) {
  const { t } = useTranslation();
  const [query, search] = useState("");
  const [collapsed, fold] = useState<number[]>([]);
  const [edit, setEdit] = useState<{
    title: string;
    initial: string;
    apply: (c: Catalog, name: string) => void;
    create: boolean;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { book, index } = current(catalog);
  function ask(
    title: string,
    initial: string,
    apply: (c: Catalog, name: string) => void,
    create = false,
  ) {
    setEdit({ title, initial, apply, create });
    dialog.current?.showModal();
  }
  function add(i: number) {
    ask(t("library.add"), "", (c, n) => createLeaf(c, n, i), true);
  }
  const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const needle = normalize(query.trim());
  function show() {
    fold([]);
    search("");
    toggle(true);
  }
  return (
    <>
      <button
        className="library-open"
        type="button"
        aria-label={t("library.title")}
        title={t("library.title")}
        onClick={show}
      >
        ☰
      </button>
      <nav className="pager" aria-label={book.title}>
        <button
          type="button"
          aria-label={t("tablet.actions.previousPage")}
          disabled={!index}
          onClick={() => turn(-1)}
        >
          ‹
        </button>
        <button type="button" title={book.title} onClick={show}>
          {index + 1} / {book.pages.length}
        </button>
        <button
          type="button"
          aria-label={t("tablet.actions.nextPage")}
          disabled={index === book.pages.length - 1}
          onClick={() => turn(1)}
        >
          ›
        </button>
        <button
          type="button"
          aria-label={t("library.add")}
          onClick={() => add(catalog.books.indexOf(book))}
        >
          ＋
        </button>
      </nav>
      {drawer && (
        <aside className="books" aria-label={t("library.title")}>
          <div>
            <strong>{t("library.title")}</strong>
            <button type="button" onClick={() => toggle(false)} aria-label={t("tablet.close")}>
              ×
            </button>
          </div>
          <input
            type="search"
            aria-label={t("library.search")}
            placeholder={t("library.search")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {catalog.books.map((b, i) => {
            const matches = b.pages.filter((p) =>
              normalize(`${b.title} ${p.title}`).includes(needle),
            );
            if (!matches.length) return null;
            const expanded = !!needle || !collapsed.includes(i);
            return (
              <section key={b.pages[0].id}>
                <div>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() =>
                      fold(expanded ? [...collapsed, i] : collapsed.filter((j) => i !== j))
                    }
                  >
                    {expanded ? "▾" : "▸"} {b.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`${t("library.rename")} ${b.title}`}
                    onClick={() =>
                      ask(t("library.rename"), b.title, (c, n) => {
                        c.books[i].title = n;
                      })
                    }
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    aria-label={`${t("library.add")} · ${b.title}`}
                    onClick={() => add(i)}
                  >
                    ＋
                  </button>
                </div>
                {expanded &&
                  matches.map((p) => (
                    <div key={p.id} className="leaf">
                      <button
                        type="button"
                        aria-current={p.id === catalog.active ? "page" : undefined}
                        onClick={() => void navigate({ ...structuredClone(catalog), active: p.id })}
                      >
                        {b.pages.indexOf(p) + 1}. {p.title}
                      </button>
                      <button
                        type="button"
                        aria-label={`${t("library.rename")} ${p.title}`}
                        onClick={() =>
                          ask(t("library.rename"), p.title, (c, n) => {
                            c.books[i].pages[b.pages.indexOf(p)].title = n;
                          })
                        }
                      >
                        ✎
                      </button>
                    </div>
                  ))}
              </section>
            );
          })}
          <button
            type="button"
            onClick={() => ask(t("library.newBook"), "", (c, n) => createLeaf(c, n), true)}
          >
            ＋ {t("library.newBook")}
          </button>
        </aside>
      )}
      <dialog className="naming" ref={dialog} onClose={() => setEdit(null)}>
        {edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name")).trim();
              if (!name) return;
              const next = structuredClone(catalog);
              edit.apply(next, name);
              dialog.current?.close();
              void navigate(next, edit.create);
            }}
          >
            <label>
              {edit.title}
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={edit.initial}
                ref={(node) => node?.focus()}
              />
            </label>
            <button type="button" onClick={() => dialog.current?.close()}>
              {t("tablet.close")}
            </button>
            <button type="submit">OK</button>
          </form>
        )}
      </dialog>
    </>
  );
}
