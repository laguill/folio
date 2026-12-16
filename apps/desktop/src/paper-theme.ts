/**
 * Paper styles: what the sheet looks like under the ink.
 *
 * The geometry is computed separately from the drawing, so a test can check where the lines land
 * without a canvas. The style is a display preference, not page content: the `.folio` file keeps
 * strokes only, and the same page can be read on ruled, squared or plain paper.
 */

export type PaperTheme = "plain" | "ruled" | "grid" | "small-grid" | "bullets";

export type PaperStyle = {
  theme: PaperTheme;
  /** Sheet colour, any CSS colour. */
  tone: string;
};

/** Default sheet: warm cream, wide ruled, the cosy reference. */
export const DEFAULT_PAPER: PaperStyle = { theme: "ruled", tone: "#fdfaf3" };

/** Spacing in page pixels for each theme, and what repeats. */
export const PAPER_THEMES: Record<
  PaperTheme,
  { spacing: number; marks: "none" | "rows" | "grid" | "dots" }
> = {
  plain: { spacing: 0, marks: "none" },
  ruled: { spacing: 34, marks: "rows" },
  grid: { spacing: 28, marks: "grid" },
  "small-grid": { spacing: 14, marks: "grid" },
  bullets: { spacing: 20, marks: "dots" },
};

/** Where the marks fall, in page pixels. Empty arrays for plain paper. */
export function paperGeometry(
  theme: PaperTheme,
  width: number,
  height: number,
): { rows: number[]; columns: number[] } {
  const { spacing, marks } = PAPER_THEMES[theme];
  if (marks === "none" || spacing <= 0) return { rows: [], columns: [] };
  const rows = count(height, spacing);
  const columns = marks === "grid" || marks === "dots" ? count(width, spacing) : [];
  return { rows, columns };
}

function count(size: number, spacing: number): number[] {
  const marks: number[] = [];
  for (let position = spacing; position < size; position += spacing) marks.push(position);
  return marks;
}

/** Paints the sheet: tone first, then the marks in a faint ink. */
export function paintPaper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: PaperStyle,
): void {
  ctx.save();
  ctx.fillStyle = style.tone;
  ctx.fillRect(0, 0, width, height);

  const { marks } = PAPER_THEMES[style.theme];
  if (marks === "none") {
    ctx.restore();
    return;
  }

  const { rows, columns } = paperGeometry(style.theme, width, height);
  ctx.strokeStyle = "rgba(28, 25, 40, 0.14)";
  ctx.fillStyle = "rgba(28, 25, 40, 0.28)";
  ctx.lineWidth = 1;

  if (marks === "rows") {
    ctx.beginPath();
    for (const row of rows) {
      // Half a pixel keeps a one-pixel line crisp instead of grey.
      ctx.moveTo(0, row + 0.5);
      ctx.lineTo(width, row + 0.5);
    }
    ctx.stroke();
  } else if (marks === "grid") {
    ctx.beginPath();
    for (const row of rows) {
      ctx.moveTo(0, row + 0.5);
      ctx.lineTo(width, row + 0.5);
    }
    for (const column of columns) {
      ctx.moveTo(column + 0.5, 0);
      ctx.lineTo(column + 0.5, height);
    }
    ctx.stroke();
  } else {
    for (const row of rows) {
      for (const column of columns) {
        ctx.beginPath();
        ctx.arc(column, row, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}
