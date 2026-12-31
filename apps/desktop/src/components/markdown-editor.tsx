import {
  Fragment,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { exportMarkdown, isDesktop } from "../folio";
import {
  applyParagraphs,
  editSource,
  paragraphs,
  readDocument,
  sourceView,
} from "../markdown-document";
import "./markdown-editor.css";

type Props = { requestClose: RefObject<(() => void) | null>; close: () => void };

export default function MarkdownEditor({ requestClose, close }: Props) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("Note.md");
  const [saved, setSaved] = useState("");
  const [text, setText] = useState("");
  const [visual, setVisual] = useState(false);
  const [edits, setEdits] = useState(new Map<number, string>());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [discard, setDiscard] = useState(false);
  const doc = useMemo(() => (visual ? paragraphs(text) : null), [visual, text]);
  const dirty = saved !== text || edits.size > 0;

  function leave() {
    if (busy) return;
    if (dirty) setDiscard(true);
    else close();
  }
  useImperativeHandle(requestClose, () => leave);
  useEffect(() => {
    const node = dialog.current;
    const reopen = () => node?.showModal();
    node?.addEventListener("close", reopen);
    node?.showModal();
    return () => {
      node?.removeEventListener("close", reopen);
      node?.close();
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);

  async function load(file: File) {
    if (dirty || busy) return;
    setBusy(true);
    try {
      if (!/\.q?md$/i.test(file.name) || file.size > 1024 * 1024) throw new Error();
      const input = readDocument(new Uint8Array(await file.arrayBuffer()));
      setName(file.name);
      setSaved(input);
      setText(input);
      setVisual(false);
      setMessage("");
    } catch {
      setMessage(t("markdown.invalid"));
    } finally {
      setBusy(false);
    }
  }

  function draft() {
    const result = doc && edits.size ? applyParagraphs(doc, edits) : text;
    if (result === null) setMessage(t("markdown.unsupported"));
    return result;
  }

  async function save() {
    if (busy || discard) return;
    const value = draft();
    if (value === null) return;
    setBusy(true);
    setMessage("");
    try {
      if (await exportMarkdown(value, name)) {
        setText(value);
        // A browser download can still be cancelled after the click.
        if (isDesktop) setSaved(value);
        setEdits(new Map());
        setMessage(t(isDesktop ? "markdown.saved" : "markdown.download"));
      }
    } catch {
      setMessage(t("markdown.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="md-editor"
      aria-label={t("markdown.title")}
      onCancel={(event) => {
        event.preventDefault();
        if (discard) setDiscard(false);
        else leave();
      }}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          void save();
        }
      }}
    >
      <header>
        <strong title={name}>
          {dirty && "• "}
          {name}
        </strong>
        <input
          hidden
          ref={picker}
          type="file"
          accept=".md,.qmd"
          aria-label={t("markdown.open")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void load(file);
          }}
        />
        <button type="button" disabled={busy || dirty} onClick={() => picker.current?.click()}>
          {t("markdown.open")}
        </button>
        <button
          type="button"
          aria-pressed={!visual}
          disabled={busy || discard}
          onClick={() => {
            const value = draft();
            if (value === null) return;
            setText(value);
            setEdits(new Map());
            setVisual(false);
            setMessage("");
          }}
        >
          {t("markdown.source")}
        </button>
        <button
          type="button"
          aria-pressed={visual}
          disabled={busy || discard}
          onClick={() => {
            if (visual) return;
            if (!paragraphs(text).blocks.length) {
              setMessage(t("markdown.noBlocks"));
              return;
            }
            setMessage("");
            setVisual(true);
          }}
        >
          {t("markdown.visual")}
        </button>
        <button className="md-export" type="button" disabled={busy || discard} onClick={save}>
          {t("markdown.copy")}
        </button>
        <button type="button" disabled={busy} onClick={leave}>
          {t("markdown.close")}
        </button>
      </header>
      {doc ? (
        <div className="md-visual">
          {doc.blocks.map((block, i) => (
            <Fragment key={block.start}>
              <span>{block.before}</span>
              <textarea
                rows={2}
                disabled={busy || discard}
                aria-label={t("markdown.paragraph", { number: i + 1 })}
                value={edits.get(block.start) ?? block.text}
                onChange={(event) => {
                  const next = new Map(edits);
                  if (event.target.value === block.text) next.delete(block.start);
                  else next.set(block.start, event.target.value);
                  setEdits(next);
                  setMessage("");
                }}
              />
            </Fragment>
          ))}
          <span>{doc.tail}</span>
        </div>
      ) : (
        <textarea
          className="md-source"
          aria-label={t("markdown.source")}
          spellCheck={false}
          placeholder={t("markdown.placeholder")}
          disabled={busy || discard}
          value={sourceView(text)}
          onChange={(event) => {
            setText(editSource(text, event.target.value));
            setMessage("");
          }}
        />
      )}
      <footer aria-live="polite">
        {discard ? (
          <>
            {t("markdown.confirm")}
            <button type="button" onClick={() => setDiscard(false)}>
              {t("markdown.keep")}
            </button>
            <button type="button" onClick={close}>
              {t("markdown.discard")}
            </button>
          </>
        ) : (
          message || t(visual ? "markdown.visualHint" : "markdown.sourceHint")
        )}
      </footer>
    </dialog>
  );
}
