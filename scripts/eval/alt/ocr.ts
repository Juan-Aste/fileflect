// Phase 21.6a: tesseract.js 7 with the site's model (tessdata_best int, from
// @tesseract.js-data/<lang>/4.0.0_best_int) against tessdata_fast, on the OCR
// bench images plus degraded copies (low resolution, blur, strong JPEG).
// Runs in Node (same WASM engine as the page's worker; the page adds its own
// image preparation, so the absolute numbers differ a little from ocr-escaneo.json).
//
// tessdata_fast is not in the project; get it apart (Apache-2.0):
//   cd /tmp/eval-alt && git clone -q --depth 1 --filter=blob:none --sparse https://github.com/tesseract-ocr/tessdata_fast.git tf \
//     && cd tf && git sparse-checkout set --no-cone /spa.traineddata /eng.traineddata /LICENSE
// Run: ALT_DIR=/tmp/eval-alt npx vite-node --config vitest.config.ts scripts/eval/alt/ocr.ts
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { createWorker, OEM } from "tesseract.js";
import { estimateLineHeight, OCR_PARAMETERS, ocrEnlargeFactor } from "../../../src/lib/ocr/text";
import { ROOT, SHARED } from "../fixtures";
import { similarity } from "../families/ocr";
import { writeAlt } from "./common";

const ALT_DIR = process.env.ALT_DIR ?? "/tmp/eval-alt";
const ES = "El pingüino Ñandú comió\nkiwi y papaya en enero.\n¿Cuánto cuesta? 1.250 pesos.";
const EN = "The quick brown fox\njumps over the lazy dog\nInvoice 4821 due in May";
const DENSE = Array.from({ length: 60 }, (_, i) => `Linea ${i + 1}: el veloz murcielago hindu comia feliz cardillo y kiwi.`).join("\n");

async function dense() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1654" height="2339"><rect width="100%" height="100%" fill="white"/>${DENSE.split("\n").map((l, i) => `<text x="80" y="${90 + i * 36}" font-family="DejaVu Sans, sans-serif" font-size="24" fill="#111">${l}</text>`).join("")}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
/** Half the resolution, a little blur and JPEG at 40: a poor phone photo or a cheap scan. */
const degrade = (input: Buffer | string, scale = 0.5) =>
  sharp(input)
    .metadata()
    .then((m) => sharp(input).resize(Math.round(m.width! * scale)).blur(0.8).jpeg({ quality: 40 }).toBuffer());

const images: { name: string; lang: "spa" | "eng"; expected: string; data: Buffer | string }[] = [
  { name: "ocr-es.png", lang: "spa", expected: ES, data: join(SHARED, "ocr-es.png") },
  { name: "ocr-en.jpg", lang: "eng", expected: EN, data: join(SHARED, "ocr-en.jpg") },
  { name: "ocr-es.tiff", lang: "spa", expected: ES, data: join(SHARED, "ocr-es.tiff") },
  { name: "large-dense-60-lines.png", lang: "spa", expected: DENSE, data: await dense() },
  { name: "degradada: ocr-es.png", lang: "spa", expected: ES, data: await degrade(join(SHARED, "ocr-es.png")) },
  { name: "degradada: ocr-en.jpg", lang: "eng", expected: EN, data: await degrade(join(SHARED, "ocr-en.jpg")) },
  { name: "degradada: dense ~100 dpi", lang: "spa", expected: DENSE, data: await degrade(await dense()) },
  { name: "degradada: dense ~70 dpi", lang: "spa", expected: DENSE, data: await degrade(await dense(), 0.35) },
  // The same poor image enlarged ×2.5 before the OCR: preparation instead of another model.
  { name: "degradada ~70 dpi ampliada ×2,5", lang: "spa", expected: DENSE, data: await degrade(await dense(), 0.35).then((b) => sharp(b).metadata().then((m) => sharp(b).resize(Math.round(m.width! * 2.5), null, { kernel: "lanczos3" }).png().toBuffer())) },
];

// Phase 22.6: the site's own rule (src/lib/ocr/text.ts) applied before the OCR:
// measure the text lines and enlarge only when they are tiny. "regla del sitio"
// rows are the same images after that rule; `factor` 1 means it left them alone.
for (const img of [...images]) {
  const { data, info } = await sharp(img.data).greyscale().raw().toBuffer({ resolveWithObject: true });
  const lineHeight = estimateLineHeight(new Uint8Array(data), info.width, info.height);
  const factor = Math.round(ocrEnlargeFactor(lineHeight) * 100) / 100;
  console.log(JSON.stringify({ rule: img.name, lineHeight, factor }));
  if (factor > 1) images.push({ ...img, name: `${img.name} (regla del sitio ×${factor})`, data: await sharp(img.data).resize(Math.round(info.width * factor), null, { kernel: "lanczos3" }).png().toBuffer() });
}

const models = {
  "best_int (sitio)": { path: (lang: string) => join(ROOT, "node_modules", "@tesseract.js-data", lang, "4.0.0_best_int"), gzip: true },
  "tessdata_fast": { path: () => join(ALT_DIR, "tf"), gzip: false },
};

const cachePath = join(ALT_DIR, "tesseract-cache");
mkdirSync(cachePath, { recursive: true });
const rows: Record<string, unknown>[] = [];
for (const [model, m] of Object.entries(models)) {
  if (model === "tessdata_fast" && !existsSync(join(ALT_DIR, "tf", "spa.traineddata"))) continue; // optional comparison, see the header
  for (const lang of ["spa", "eng"] as const) {
    const t0 = performance.now();
    const worker = await createWorker(lang, OEM.LSTM_ONLY, { langPath: m.path(lang), gzip: m.gzip, cachePath: join(cachePath, model.replace(/\W/g, "")), cacheMethod: "none" });
    await worker.setParameters(OCR_PARAMETERS); // like the page does
    const loadMs = Math.round(performance.now() - t0);
    for (const img of images.filter((i) => i.lang === lang)) {
      const t = performance.now();
      const { data } = await worker.recognize(img.data);
      rows.push({ model, lang, image: img.name, similarity: Math.round(similarity(img.expected, data.text) * 1000) / 10, ms: Math.round(performance.now() - t), loadMs });
      console.log(JSON.stringify(rows.at(-1)));
    }
    await worker.terminate();
  }
}
writeAlt("ocr", { note: "similarity = parecido de Levenshtein en % (families/ocr.ts); loadMs = crear el worker y cargar el modelo", rows });
