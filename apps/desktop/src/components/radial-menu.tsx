import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Tool } from "../erase";
import type { TabletAction } from "../tablet-buttons";

const items = [
  ["pen", "pen", "M4 20l5-1 12-12-4-4L5 15z M14 6l4 4"],
  ["pencil", "pencil", "M3 21l2-6L17 3l4 4L9 19z M5 15l4 4 M14 6l4 4"],
  ["highlighter", "highlighter", "M6 14l9-11 6 6-11 9z M7 15l-4 5h5l2-2 M13 21h8"],
  ["eraser", "eraser", "M3 14L14 3l7 7-10 10H9z M8 9l7 7 M10 20h11"],
  ["undo", "undo", "M9 5l-6 6 6 6 M3 11h11a6 6 0 016 6v2"],
  ["note", "note", "M4 4h16v11l-5 5H4z M14 20v-6h6 M8 9h8"],
  ["shapes", "shapes", "M3 3h10v10H3z M21 15a6 6 0 11-12 0 6 6 0 0112 0"],
  ["cycleColor", "colors", ""],
] as const;

export function RadialMenu({
  at,
  tool,
  color,
  shapes,
  select,
  close,
}: {
  at: { x: number; y: number };
  tool: Tool;
  color: string;
  shapes: boolean;
  select: (action: TabletAction) => void;
  close: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="radial"
      aria-label={t("tablet.actions.radial")}
      style={{
        left: `clamp(var(--half), ${at.x}px, 100vw - var(--half))`,
        top: `clamp(var(--half), ${at.y}px, 100vh - var(--half))`,
      }}
      onCancel={close}
      onKeyDown={(event) => {
        const step =
          event.key === "ArrowRight" || event.key === "ArrowDown"
            ? 1
            : event.key === "ArrowLeft" || event.key === "ArrowUp"
              ? -1
              : 0;
        if (!step) return;
        event.preventDefault();
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>(".radial-item"),
        );
        const active = document.activeElement;
        const index = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
        buttons[
          index < 0
            ? step === 1
              ? 0
              : buttons.length - 1
            : (index + step + buttons.length) % buttons.length
        ]?.focus();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <button
        type="button"
        className="radial-center"
        aria-label={t("tablet.close")}
        onClick={close}
      >
        ×
      </button>
      {items.map(([action, label, path], index) => {
        const angle = (index * Math.PI) / 4;
        const active = action === tool || (action === "shapes" && shapes);
        return (
          <button
            key={action}
            type="button"
            className="radial-item"
            data-active={active}
            aria-pressed={
              action === "pen" ||
              action === "pencil" ||
              action === "highlighter" ||
              action === "eraser" ||
              action === "shapes"
                ? active
                : undefined
            }
            aria-label={t(`tablet.actions.${action}`)}
            style={{ left: `${50 + 36 * Math.sin(angle)}%`, top: `${50 - 36 * Math.cos(angle)}%` }}
            onClick={() => select(action)}
          >
            {path ? (
              <svg
                aria-hidden="true"
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={path} />
              </svg>
            ) : (
              <span className="radial-swatch" style={{ backgroundColor: color }} />
            )}
            {t(`palette.${label}`)}
          </button>
        );
      })}
    </dialog>
  );
}
