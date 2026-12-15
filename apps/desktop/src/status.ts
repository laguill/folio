import type { TFunction } from "i18next";
import type { MessageKey } from "./i18n";
import type { DrawnShape } from "./shapes";

export type StatusMessage =
  | { kind: "key"; key: MessageKey; values?: Record<string, string | number> }
  | { kind: "shape"; shape: DrawnShape }
  | { kind: "raw"; text: string };

/** Resolves a status descriptor at render time so a language switch retranslates it. */
export function renderStatus(status: StatusMessage, t: TFunction): string {
  if (status.kind === "raw") return status.text;
  if (status.kind === "shape") {
    return t("status.shapeRecognised", { shape: t(`shapes.${status.shape}`) });
  }
  return status.values ? t(status.key, status.values) : t(status.key);
}
