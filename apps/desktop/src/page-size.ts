import { MM } from "./paper-theme";

/**
 * Page sizes, in millimetres for the paper formats and in CSS pixels at 96 dpi once converted.
 *
 * `infinite` has no fixed size: the page fills whatever space the window gives it, which is what
 * the first version always did.
 */
export type PageSize = "a4" | "a5" | "infinite";

export const PAGE_SIZES: Record<
  Exclude<PageSize, "infinite">,
  { widthMm: number; heightMm: number }
> = {
  a4: { widthMm: 210, heightMm: 297 },
  a5: { widthMm: 148, heightMm: 210 },
};

export type Dimensions = { width: number; height: number };

/** Page pixels for a chosen size. `viewport` is only used by the infinite page. */
export function pageDimensions(size: PageSize, viewport: Dimensions): Dimensions {
  if (size === "infinite") {
    return { width: Math.max(1, viewport.width), height: Math.max(1, viewport.height) };
  }
  const spec = PAGE_SIZES[size];
  return { width: Math.round(spec.widthMm * MM), height: Math.round(spec.heightMm * MM) };
}

/** The size whose dimensions match a saved page, or `infinite` when none does. */
export function sizeOfPage(width: number, height: number): PageSize {
  for (const size of Object.keys(PAGE_SIZES) as Array<Exclude<PageSize, "infinite">>) {
    const dims = pageDimensions(size, { width, height });
    if (Math.abs(dims.width - width) <= 2 && Math.abs(dims.height - height) <= 2) return size;
  }
  return "infinite";
}
