import { type AnnotationSession, cloneStroke, newAnnotationSession } from "../annotation-format";
import type { Stroke } from "../folio";

export type AnnotationAction =
  | { kind: "add"; stroke: Stroke }
  | { kind: "clear"; strokes: Stroke[] };

export type HistorySnapshot = {
  strokes: Stroke[];
  strokeCount: number;
  canUndo: boolean;
  canRedo: boolean;
};

/**
 * Ordered strokes plus reversible commands. Strokes and actions are copied at
 * the boundary, so callers cannot mutate history by keeping a reference.
 * A new action after undo discards the redo stack, as a linear editor expects.
 */
export class AnnotationHistory {
  private strokes: Stroke[] = [];
  private undoStack: AnnotationAction[] = [];
  private redoStack: AnnotationAction[] = [];

  snapshot(): HistorySnapshot {
    return {
      strokes: this.strokes.map(cloneStroke),
      strokeCount: this.strokes.length,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
    };
  }

  /** Read-only live view for the renderer; avoids cloning on every frame. */
  view(): readonly Stroke[] {
    return this.strokes;
  }

  addStroke(stroke: Stroke): void {
    const stored = cloneStroke(stroke);
    this.strokes.push(stored);
    this.undoStack.push({ kind: "add", stroke: cloneStroke(stored) });
    this.redoStack = [];
  }

  /** Clears every stroke as one undoable action. Returns false when empty. */
  clear(): boolean {
    if (this.strokes.length === 0) return false;
    const previous = this.strokes.map(cloneStroke);
    this.strokes = [];
    this.undoStack.push({ kind: "clear", strokes: previous });
    this.redoStack = [];
    return true;
  }

  undo(): boolean {
    const action = this.undoStack.pop();
    if (!action) return false;
    if (action.kind === "add") {
      this.strokes.pop();
    } else {
      this.strokes = action.strokes.map(cloneStroke);
    }
    this.redoStack.push(action);
    return true;
  }

  redo(): boolean {
    const action = this.redoStack.pop();
    if (!action) return false;
    if (action.kind === "add") {
      this.strokes.push(cloneStroke(action.stroke));
    } else {
      this.strokes = [];
    }
    this.undoStack.push(action);
    return true;
  }

  /** Replaces the session and starts a fresh history, for persistence restore. */
  replace(strokes: Stroke[]): void {
    this.strokes = strokes.map(cloneStroke);
    this.undoStack = [];
    this.redoStack = [];
  }

  toSession(width: number, height: number): AnnotationSession {
    return {
      ...newAnnotationSession(width, height),
      strokes: this.strokes.map(cloneStroke),
    };
  }
}
