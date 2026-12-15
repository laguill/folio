import type { Stroke } from "./folio";

/** Format identifier written by this build; see `docs/format.md`. */
export const ANNOTATION_FORMAT = "folio.annotations/1";
export const ANNOTATION_VERSION = 1;

/** One overlay session, matching `folio_core::AnnotationSession`. */
export type AnnotationSession = {
  format: string;
  version: number;
  width: number;
  height: number;
  strokes: Stroke[];
};

export function cloneStroke(stroke: Stroke): Stroke {
  return {
    color: stroke.color,
    points: stroke.points.map((point) => ({ ...point })),
  };
}

export function newAnnotationSession(width: number, height: number): AnnotationSession {
  return {
    format: ANNOTATION_FORMAT,
    version: ANNOTATION_VERSION,
    width,
    height,
    strokes: [],
  };
}
