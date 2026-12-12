/** From this many pages the PDF to PowerPoint tool warns about the size of the deck (phase 22.10). */
export const PPTX_WARN_PAGES = 50;

/**
 * Measured per slide at 150 DPI (bench `pdf-imagenes`): about 16 KB for a text
 * page (palette PNG), about 600 KB for a full-page photo (JPEG q78).
 */
const MB_PER_PAGE_MIN = 0.02;
const MB_PER_PAGE_MAX = 0.6;
/** 220 DPI renders about 2.15 times the pixels of 150 DPI. */
const HIGH_FACTOR = 2.15;

/** Rough range, in whole MB, of the .pptx made from `pages` pages; the real size depends on how many pages are photos. */
export function estimatePptxMb(pages: number, high: boolean): { min: number; max: number } {
  const f = high ? HIGH_FACTOR : 1;
  return {
    min: Math.max(1, Math.round(pages * MB_PER_PAGE_MIN * f)),
    max: Math.max(1, Math.round(pages * MB_PER_PAGE_MAX * f)),
  };
}
