// "PDF to PowerPoint" (phase 22.9): which picture format suits a rendered
// page. Pages of few colors (text, flat drawings) go as a 16-color palette PNG
// (sharp and ~10x lighter than JPEG); photos and gradients stay JPEG, which a
// 16-color palette would band.
import type { RawImage } from "@/lib/image/pixels";

export type PageFormat = "png" | "jpeg";

/** Colors a page may keep in its palette PNG (4 bits per pixel). */
export const PAGE_PALETTE_COLORS = 16;
/** The sample grid's longer side: enough to see a picture covering a few percent of the page. */
const SAMPLE_SIDE = 300;
/** A pixel whose channels differ by at most this much is gray (part of the black-to-white ramp). */
const GRAY_CHROMA = 24;
/**
 * Most samples outside the 16 commonest colors allowed. Antialiased text adds
 * grays outside them (2.7% on a dense 300-page text document at 150 DPI), a
 * photo or gradient many more (12.6% on scan.pdf, 28% on a page with a photo,
 * 95% on full-page photos), and so does a gray photo (~50%).
 */
const MAX_OUTSIDE = 0.08;
/**
 * Of which in color at most: a palette has room for a few colored inks and
 * their antialiasing, not for color photos (12% on scan.pdf). Text in gray or
 * in a few flat colors stays far below.
 */
const MAX_OUTSIDE_COLORED = 0.005;

export interface PageColorStats {
  /** Pixels looked at (a grid over the page, about 300 on the longer side). */
  samples: number;
  /** Distinct colors with 5 bits per channel. */
  colors: number;
  /** Share of samples outside the 16 commonest colors. */
  outside: number;
  /** Share of samples outside the 16 commonest colors that are not gray. */
  outsideColored: number;
}

/**
 * Counts the colors of a rendered page on a grid of its own pixels (not a
 * scaled-down copy: shrinking blurs text into many grays and would make every
 * text page look like a picture). Colors are reduced to 5 bits per channel so
 * scanner and JPEG noise do not count as new colors.
 */
export function pageColorStats({ width, height, data }: RawImage): PageColorStats {
  const step = Math.max(1, Math.ceil(Math.max(width, height) / SAMPLE_SIDE));
  const bins = new Uint32Array(1 << 15);
  let samples = 0;
  for (let y = 0; y < height; y += step)
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      bins[((data[i]! >> 3) << 10) | ((data[i + 1]! >> 3) << 5) | (data[i + 2]! >> 3)]!++;
      samples++;
    }
  const used: number[] = [];
  for (let k = 0; k < bins.length; k++) if (bins[k]) used.push(k);
  used.sort((a, b) => bins[b]! - bins[a]!);
  let outside = 0;
  let outsideColored = 0;
  for (const k of used.slice(PAGE_PALETTE_COLORS)) {
    const r = (k >> 10) << 3;
    const g = ((k >> 5) & 31) << 3;
    const b = (k & 31) << 3;
    outside += bins[k]!;
    if (Math.max(r, g, b) - Math.min(r, g, b) > GRAY_CHROMA) outsideColored += bins[k]!;
  }
  return { samples, colors: used.length, outside: samples ? outside / samples : 0, outsideColored: samples ? outsideColored / samples : 0 };
}

/** Palette PNG for pages of few colors, JPEG for the rest. */
export function choosePageFormat(page: RawImage | PageColorStats): PageFormat {
  const stats = "data" in page ? pageColorStats(page) : page;
  return stats.outside <= MAX_OUTSIDE && stats.outsideColored <= MAX_OUTSIDE_COLORED ? "png" : "jpeg";
}
