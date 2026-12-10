// Where page numbers and watermarks go on a page, as the reader sees it
// (origin bottom-left, points). Pure and without pdf-lib: `stamp.ts` draws
// with it and the tools' live preview overlays the same boxes on a thumbnail.

export type StampPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export type StampSize = "small" | "medium" | "large";
export type WatermarkLayout = "diagonal" | "horizontal" | "tiled";

export const MAX_STAMP_TEXT = 200;

/** Visible page size (after /Rotate). */
export interface PageBox {
  width: number;
  height: number;
}

/** A stamp drawn centered on (cx, cy), turned `angle` degrees counter-clockwise. */
export interface Placement {
  cx: number;
  cy: number;
  angle: number;
}

// --- Text boxes

/**
 * Height of a Helvetica (or Helvetica-Bold) stamp box per point of font size:
 * the font's ascender (718/1000) × 0.72, about its cap height, so the text
 * looks centered. Same as `font.heightAtSize(size, { descender: false }) * 0.72`.
 */
export const HELVETICA_BOX_HEIGHT = 0.718 * 0.72;

/** Fonts for text Helvetica can't encode (Chinese, emoji...), drawn as an image. */
export const FALLBACK_FONT = `system-ui, "Noto Sans", "PingFang SC", "Microsoft YaHei", sans-serif`;
/** Height of that image per point of font size. */
export const FALLBACK_BOX_HEIGHT = 1.25;

/** Windows-1252 characters outside Latin-1, which the standard fonts also encode. */
const CP1252_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";

/** Whether the standard PDF fonts (WinAnsi encoding) can write the text. */
export function helveticaEncodable(text: string) {
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code < 0x20 || (code >= 0x7f && code < 0xa0) || code > 0xff) {
      if (!CP1252_EXTRA.includes(char)) return false;
    }
  }
  return true;
}

// --- Page numbers

const NUMBER_SIZES: Record<StampSize, number> = { small: 9, medium: 11, large: 14 };
/** Distance from the page edge to page numbers (about 1 cm). */
export const NUMBER_MARGIN = 28;
export const NUMBER_COLOR: [number, number, number] = [0.15, 0.15, 0.15];

export const pageNumberFontSize = (size: StampSize) => NUMBER_SIZES[size];

export function pageNumberText(template: string, n: number, total: number) {
  return template.replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total));
}

/** The number on page `index` (0-based) and the last number, or null for an unnumbered cover. */
export function pageNumberOf(index: number, pageCount: number, { start, skipFirst }: { start: number; skipFirst: boolean }) {
  const first = skipFirst ? 1 : 0;
  if (index < first || index >= pageCount) return null;
  return { n: start + index - first, total: start + pageCount - first - 1 };
}

/** Where a page number box of `width` × `height` goes. */
export function pageNumberPlacement(page: PageBox, position: StampPosition, width: number, height: number): Placement {
  const [vertical, horizontal] = position.split("-") as ["top" | "bottom", "left" | "center" | "right"];
  const cx = horizontal === "left" ? NUMBER_MARGIN + width / 2 : horizontal === "right" ? page.width - NUMBER_MARGIN - width / 2 : page.width / 2;
  const cy = vertical === "bottom" ? NUMBER_MARGIN + height / 2 : page.height - NUMBER_MARGIN - height / 2;
  return { cx, cy, angle: 0 };
}

// --- Watermark

/** Share of the page the text spans (diagonal / width), or its size against the short side when tiled. */
const WATERMARK_SPAN: Record<StampSize, number> = { small: 0.45, medium: 0.65, large: 0.85 };
const TILE_SIZE: Record<StampSize, number> = { small: 0.035, medium: 0.05, large: 0.075 };
/** Tiled copies per page at most (tiny text on a huge page). */
export const MAX_TILES = 400;
/** The width of watermark text is measured once at this size; it scales with the size. */
export const WATERMARK_MEASURE_SIZE = 10;

export const watermarkOpacity = (opacity: number) => Math.min(1, Math.max(0.05, opacity));

/** Font size of the watermark on a page; `unitWidth` is the text's width at `WATERMARK_MEASURE_SIZE`. */
export function watermarkFontSize(page: PageBox, layout: WatermarkLayout, size: StampSize, unitWidth: number) {
  const short = Math.min(page.width, page.height);
  if (layout === "tiled") return short * TILE_SIZE[size];
  const span = layout === "diagonal" ? Math.hypot(page.width, page.height) : page.width;
  return Math.min((span * WATERMARK_SPAN[size] * WATERMARK_MEASURE_SIZE) / unitWidth, short * 0.4);
}

/**
 * Where the watermark copies go, for a text box of `width` × `height` drawn
 * at `fontSize`; null when tiling would need too many copies.
 */
export function watermarkPlacements(page: PageBox, layout: WatermarkLayout, fontSize: number, width: number, height: number): Placement[] | null {
  if (layout !== "tiled") {
    const angle = layout === "diagonal" ? (Math.atan2(page.height, page.width) * 180) / Math.PI : 0;
    return [{ cx: page.width / 2, cy: page.height / 2, angle }];
  }
  const stepX = width + fontSize * 2;
  const stepY = fontSize * 4;
  // Cover the page's diagonal so the turned rows reach every corner.
  const reach = Math.hypot(page.width, page.height);
  const cols = Math.ceil(reach / stepX) + 1;
  const rows = Math.ceil(reach / stepY) + 1;
  if (cols * rows > MAX_TILES * 4) return null;
  const a = (30 * Math.PI) / 180;
  const margin = Math.max(width, height) / 2;
  const placements: Placement[] = [];
  for (let r = -rows; r <= rows && placements.length < MAX_TILES; r++) {
    for (let c = -cols; c <= cols && placements.length < MAX_TILES; c++) {
      // Rows offset like bricks, laid along the 30° direction.
      const u = (c + (r % 2 ? 0.5 : 0)) * stepX;
      const v = r * stepY;
      const cx = page.width / 2 + u * Math.cos(a) - v * Math.sin(a);
      const cy = page.height / 2 + u * Math.sin(a) + v * Math.cos(a);
      if (cx < -margin || cy < -margin || cx > page.width + margin || cy > page.height + margin) continue;
      placements.push({ cx, cy, angle: 30 });
    }
  }
  return placements;
}
