// Pure helpers of the OCR tools (kept apart from tesseract.js so pages and
// tests can use them without loading the engine).

export const ocrLanguages = ["es", "en", "pt", "fr", "zh"] as const;
export type OcrLanguage = (typeof ocrLanguages)[number];

/** Tesseract model names. */
export const tesseractLanguage: Record<OcrLanguage, string> = { es: "spa", en: "eng", pt: "por", fr: "fra", zh: "chi_sim" };

/**
 * Tesseract settings for every recognition. Images rarely carry a real
 * resolution and 300 dpi is what the models expect. Sauvola (adaptive)
 * thresholding instead of the default global Otsu: on a photo of grey paper
 * pasted on a white page, Otsu turned the whole grey area black and no text
 * was found at all; the clean fixtures read the same either way.
 */
export const OCR_PARAMETERS = { user_defined_dpi: "300", thresholding_method: "2" } as const;

/** Beyond this the image is reduced: bigger only costs time and memory. */
export const OCR_MAX_SIDE = 4000;

/** Only images this small (longest side, px) are measured for enlarging: a bigger one already has the pixels it has. */
export const OCR_ENLARGE_MAX_SIDE = 1500;
/** Text lines (the band of ink of a line, about its x-height plus ascenders) shorter than this (px) are too small for tesseract and get enlarged. */
export const OCR_MIN_LINE_HEIGHT = 7;
/** The line height (px) the enlarged text is brought to: a little above the smallest text that reads well (measured: 70 dpi pages read best at about ×1.8, more makes it worse). */
export const OCR_TARGET_LINE_HEIGHT = 9;
/** Enlarging more than this only blows up noise. */
export const OCR_MAX_ENLARGE = 3;

/**
 * Median height (px) of the text lines of a greyscale image, or 0 when it
 * doesn't look like lines of text (fewer than 3 bands of ink). Ink is what
 * differs a lot from the median grey, so light-on-dark text counts too. A
 * row belongs to a line when it has at least a quarter of the ink of the
 * busiest rows; a line is a run of such rows.
 */
export function estimateLineHeight(gray: Uint8Array, width: number, height: number): number {
  if (width < 8 || height < 8 || gray.length < width * height) return 0;
  const histogram = new Uint32Array(256);
  for (let i = 0; i < width * height; i++) histogram[gray[i]]++;
  let seen = 0;
  let median = 0;
  while (median < 255 && seen + histogram[median] < (width * height) / 2) seen += histogram[median++];
  const rows = new Uint32Array(height);
  for (let y = 0; y < height; y++) {
    let ink = 0;
    for (let x = 0; x < width; x++) if (Math.abs(gray[y * width + x] - median) > 60) ink++;
    rows[y] = ink;
  }
  const sorted = Array.from(rows).sort((a, b) => a - b);
  // Known limit: with text on under 10% of the rows this gives 0 (no enlarging), the safe side.
  const busy = sorted[Math.floor(sorted.length * 0.9)];
  if (busy < 2) return 0;
  const limit = busy / 4;
  const lines: number[] = [];
  let run = 0;
  for (let y = 0; y <= height; y++) {
    if (y < height && rows[y] >= limit) run++;
    else if (run) {
      lines.push(run);
      run = 0;
    }
  }
  if (lines.length < 3) return 0;
  lines.sort((a, b) => a - b);
  return lines[Math.floor(lines.length / 2)];
}

/** How much to enlarge an image whose text lines are `lineHeight` px tall (1 = leave it). */
export function ocrEnlargeFactor(lineHeight: number): number {
  if (lineHeight < 3 || lineHeight >= OCR_MIN_LINE_HEIGHT) return 1;
  return Math.min(OCR_MAX_ENLARGE, OCR_TARGET_LINE_HEIGHT / lineHeight);
}

/**
 * The size an image is recognized at. Huge photos are reduced. Images are
 * enlarged only by `enlarge` (see ocrEnlargeFactor), which the caller works
 * out from the size of the text: enlarging text of normal size makes it worse
 * (a 48 px Chinese line upscaled 2× was misread), but a low-resolution scan
 * with tiny text reads much better once enlarged.
 */
export function ocrSize(width: number, height: number, enlarge = 1): { width: number; height: number } {
  const longest = Math.max(width, height) * enlarge;
  const scale = (longest > OCR_MAX_SIDE ? OCR_MAX_SIDE / longest : 1) * enlarge;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const CJK = "\\u2e80-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef";
const cjkGap = new RegExp(`(?<=[${CJK}])[ \\t]+(?=[${CJK}])`, "g");

/**
 * Tidies tesseract's output: no spaces between Chinese characters (it puts
 * one between most of them), no trailing spaces, at most one blank line in a
 * row, and a final newline.
 */
export function cleanOcrText(text: string, language: OcrLanguage): string {
  let clean = text.replace(/\r\n?/g, "\n");
  if (language === "zh") clean = clean.replace(cjkGap, "");
  clean = clean
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return clean ? `${clean}\n` : "";
}
