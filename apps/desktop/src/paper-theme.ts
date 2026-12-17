/**
 * Paper styles: what the sheet looks like under the ink.
 *
 * Rulings follow the millimetre standards of French school paper: Séyès is an 8 mm grid whose row
 * carries three 2 mm guide lines and a red margin, petits carreaux are a 5 mm grid, ruled is 8 mm
 * lines and dots sit every 5 mm. One CSS pixel is 1/96 inch, so a millimetre is 96/25.4 px.
 *
 * The style is a display preference, not page content: the `.folio` file keeps strokes only.
 */

export type PaperTheme = "plain" | "ruled" | "seyes" | "grid" | "dots";

export type PaperStyle = {
  theme: PaperTheme;
  /** Sheet colour, any CSS colour. */
  tone: string;
};

/** One millimetre in CSS pixels. */
export const MM = 96 / 25.4;

/** Marge rouge of Séyès paper, from the left edge. */
export const SEYES_MARGIN_MM = 32;

/** Soft sheets: warm cream is the default, screen white is not offered. */
export const PAPER_TONES = [
  { id: "cream", value: "#f6efe0" },
  { id: "ivory", value: "#fbf7ee" },
  { id: "sepia", value: "#efe3cf" },
  { id: "sage", value: "#e6ead8" },
  { id: "sand", value: "#f1e4d3" },
] as const;

export const DEFAULT_PAPER: PaperStyle = { theme: "ruled", tone: "#f6efe0" };

/** What a theme draws, in millimetres. Zero spacing means the mark is absent. */
export const PAPER_THEMES: Record<
  PaperTheme,
  { fineRowMm: number; strongRowMm: number; columnMm: number; dotMm: number; margin: boolean }
> = {
  plain: { fineRowMm: 0, strongRowMm: 0, columnMm: 0, dotMm: 0, margin: false },
  ruled: { fineRowMm: 0, strongRowMm: 8, columnMm: 0, dotMm: 0, margin: false },
  seyes: { fineRowMm: 2, strongRowMm: 8, columnMm: 8, dotMm: 0, margin: true },
  grid: { fineRowMm: 0, strongRowMm: 5, columnMm: 5, dotMm: 0, margin: false },
  dots: { fineRowMm: 0, strongRowMm: 0, columnMm: 0, dotMm: 5, margin: false },
};

/** Marks of one sheet, in page pixels, computed without a canvas. */
export type PaperMarks = {
  fineRows: number[];
  strongRows: number[];
  columns: number[];
  dots: Array<{ x: number; y: number }>;
  margin: number | null;
};

export function paperMarks(theme: PaperTheme, width: number, height: number): PaperMarks {
  const spec = PAPER_THEMES[theme];
  const fineRows = spec.fineRowMm > 0 ? positions(height, spec.fineRowMm * MM) : [];
  const strongRows = spec.strongRowMm > 0 ? positions(height, spec.strongRowMm * MM) : [];
  // Fine lines that coincide with a strong line are skipped: the strong line stands for both.
  const keptFine = fineRows.filter(
    (row) => !strongRows.some((strong) => Math.abs(strong - row) < 0.5),
  );
  const columns = spec.columnMm > 0 ? positions(width, spec.columnMm * MM) : [];
  const dots =
    spec.dotMm > 0
      ? positions(width, spec.dotMm * MM).flatMap((x) =>
          positions(height, spec.dotMm * MM).map((y) => ({ x, y })),
        )
      : [];
  const margin = spec.margin ? SEYES_MARGIN_MM * MM : null;
  return {
    fineRows: keptFine,
    strongRows,
    columns,
    dots,
    margin: margin !== null && margin < width ? margin : null,
  };
}

function positions(size: number, spacing: number): number[] {
  const marks: number[] = [];
  for (let position = spacing; position < size; position += spacing) marks.push(position);
  return marks;
}

/** Paints the sheet: tone first, then the ruling in its classic colours. */
export function paintPaper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: PaperStyle,
): void {
  ctx.save();
  ctx.fillStyle = style.tone;
  ctx.fillRect(0, 0, width, height);

  const { fineRows, strongRows, columns, dots, margin } = paperMarks(style.theme, width, height);

  if (fineRows.length > 0 || columns.length > 0) {
    ctx.strokeStyle = "rgba(72, 110, 170, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const row of fineRows) {
      ctx.moveTo(0, row + 0.5);
      ctx.lineTo(width, row + 0.5);
    }
    for (const column of columns) {
      ctx.moveTo(column + 0.5, 0);
      ctx.lineTo(column + 0.5, height);
    }
    ctx.stroke();
  }

  if (strongRows.length > 0) {
    ctx.strokeStyle =
      style.theme === "seyes" ? "rgba(110, 80, 160, 0.45)" : "rgba(72, 110, 170, 0.32)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const row of strongRows) {
      ctx.moveTo(0, row + 0.5);
      ctx.lineTo(width, row + 0.5);
    }
    ctx.stroke();
  }

  if (margin !== null) {
    ctx.strokeStyle = "rgba(190, 70, 70, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin + 0.5, 0);
    ctx.lineTo(margin + 0.5, height);
    ctx.stroke();
  }

  if (dots.length > 0) {
    ctx.fillStyle = "rgba(60, 70, 90, 0.38)";
    for (const dot of dots) {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
