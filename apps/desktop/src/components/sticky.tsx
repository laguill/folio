import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { StickyNote } from "../folio";

const colors = ["#fff1a8", "#c5f3d9", "#cde8ff", "#ffd1df", "#e4d7ff"];
const width = 196;
const height = 152;

function position(canvas: HTMLCanvasElement, zoom: number, x: number, y: number) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(rect.width / zoom - width, x)),
    y: Math.max(0, Math.min(rect.height / zoom - height, y)),
  };
}

export function newNote(
  canvas: HTMLCanvasElement,
  zoom: number,
  count: number,
  at?: { x: number; y: number } | null,
): StickyNote {
  const rect = canvas.getBoundingClientRect();
  const view = canvas.closest(".paper-shell")?.getBoundingClientRect() ?? rect;
  const offset = (count % 5) * 20;
  const x = (Math.max(0, view.left - rect.left) + 32) / zoom + offset;
  const y = (Math.max(0, view.top - rect.top) + 32) / zoom + offset;
  return {
    id: crypto.randomUUID(),
    text: "",
    color: colors[count % colors.length],
    ...position(
      canvas,
      zoom,
      at ? (at.x - rect.left) / zoom - width / 2 : x,
      at ? (at.y - rect.top) / zoom - height / 2 : y,
    ),
  };
}

export function Sticky({
  note,
  zoom,
  focus,
  cancel,
  change,
  remove,
}: {
  note: StickyNote;
  zoom: number;
  focus: boolean;
  cancel: number;
  change: (note: StickyNote, checkpoint?: boolean) => void;
  remove: () => void;
}) {
  const { t } = useTranslation();
  const field = useRef<HTMLTextAreaElement>(null);
  const editing = useRef(false);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    if (focus) field.current?.focus({ preventScroll: true });
  }, [focus]);
  useEffect(() => {
    if (cancel >= 0) {
      editing.current = false;
      drag.current = null;
    }
  }, [cancel]);
  return (
    <div
      className="sticky"
      style={{
        width,
        height,
        left: note.x * zoom,
        top: note.y * zoom,
        transform: `scale(${zoom})`,
        backgroundColor: note.color,
      }}
    >
      <div className="sticky-actions">
        <button
          type="button"
          className="grip"
          aria-label={t("palette.move")}
          title={t("palette.move")}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              x: event.clientX / zoom - note.x,
              y: event.clientY / zoom - note.y,
              moved: false,
            };
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            const canvas = event.currentTarget.closest(".sheet")?.querySelector("canvas");
            if (!start || !canvas) return;
            const next = position(
              canvas,
              zoom,
              event.clientX / zoom - start.x,
              event.clientY / zoom - start.y,
            );
            if (next.x === note.x && next.y === note.y) return;
            change({ ...note, ...next }, !start.moved);
            start.moved = true;
          }}
          onKeyDown={(event) => {
            const canvas = event.currentTarget.closest(".sheet")?.querySelector("canvas");
            if (!canvas || !event.key.startsWith("Arrow")) return;
            event.preventDefault();
            const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
            const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
            change({ ...note, ...position(canvas, zoom, note.x + dx * 8, note.y + dy * 8) });
          }}
        >
          ⠿
        </button>
        <button
          type="button"
          aria-label={t("palette.tint")}
          title={t("palette.tint")}
          onClick={() =>
            change({ ...note, color: colors[(colors.indexOf(note.color) + 1) % colors.length] })
          }
        >
          ◐
        </button>
        <button
          type="button"
          aria-label={t("palette.remove")}
          title={t("palette.remove")}
          onClick={remove}
        >
          ×
        </button>
      </div>
      <textarea
        ref={field}
        aria-label={t("palette.note")}
        placeholder={t("palette.placeholder")}
        value={note.text}
        onBlur={() => {
          editing.current = false;
        }}
        onChange={(event) => {
          change({ ...note, text: event.target.value }, !editing.current);
          editing.current = true;
        }}
      />
    </div>
  );
}
