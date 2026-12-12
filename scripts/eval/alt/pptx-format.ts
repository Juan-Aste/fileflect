// Phase 22.9: "PDF a PowerPoint" with the picture format chosen per page
// (src/lib/pdf/page-format.ts): palette PNG (gifenc 16 colors, packed at 4
// bits) for pages of few colors, JPEG q78 for the rest, against the old JPEG
// q90 everywhere. Every page is rendered with pdf.js + @napi-rs/canvas (as in
// pptx.ts) and the whole deck is built with the site's buildPptx. JPEG comes
// from sharp (libjpeg-turbo, like Chromium's encoder), so sizes are close to
// the browser's but not byte-identical.
// Run: npx vite-node --config vitest.config.ts scripts/eval/alt/pptx-format.ts [--captures]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { quantizedPng } from "../../../src/lib/image/png-indexed";
import { choosePageFormat, pageColorStats, PAGE_PALETTE_COLORS } from "../../../src/lib/pdf/page-format";
import { buildPptx, type SlideImage } from "../../../src/lib/pdf/pptx";
import { pdfFixtures, ROOT } from "../fixtures";
import { writeAlt } from "./common";

const NAMES = ["document.pdf", "document-images.pdf", "scan.pdf", "large-12-photos.pdf", "large-300-pages.pdf"];
const DPI = 150;

type Page = { data: Uint8ClampedArray; width: number; height: number };

async function* renderPages(bytes: Uint8Array, dpi: number) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: dpi / 72 });
      const { canvas, context } = doc.canvasFactory.create(Math.floor(viewport.width), Math.floor(viewport.height)) as unknown as {
        canvas: { width: number; height: number };
        context: CanvasRenderingContext2D;
      };
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: context, viewport }).promise;
      const base = page.getViewport({ scale: 1 });
      yield { n, pt: { width: base.width, height: base.height }, image: { data: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height } as Page };
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}

const jpeg = (p: Page, quality: number) =>
  sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length), { raw: { width: p.width, height: p.height, channels: 4 } })
    .removeAlpha()
    .jpeg({ quality })
    .toBuffer()
    .then((b) => new Uint8Array(b));

/** The site's choice (PdfToPowerPointTool.tsx → slidePicture). */
async function picture(p: Page): Promise<{ data: Uint8Array; format: "png" | "jpeg" }> {
  if (choosePageFormat(p) === "png") return { data: new Uint8Array(await quantizedPng(p, PAGE_PALETTE_COLORS)), format: "png" };
  return { data: await jpeg(p, 78), format: "jpeg" };
}

/** PSNR (dB) of a picture against the rendered page, over the whole page. */
async function psnr(p: Page, encoded: Uint8Array) {
  const { data } = await sharp(encoded).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (let i = 0, j = 0; i < data.length; i += 3, j += 4) for (let c = 0; c < 3; c++) sum += (data[i + c]! - p.data[j + c]!) ** 2;
  return +(10 * Math.log10((255 * 255) / (sum / data.length))).toFixed(1);
}

/** A small crop at 1:1 of before and after, side by side, for docs/eval/capturas. */
async function capture(p: Page, after: { data: Uint8Array }, crop: { left: number; top: number; width: number; height: number }, file: string) {
  const before = await sharp(await jpeg(p, 90)).extract(crop).png().toBuffer();
  const now = await sharp(after.data).extract(crop).png().toBuffer();
  const gap = 8;
  const dir = join(ROOT, "docs", "eval", "capturas");
  mkdirSync(dir, { recursive: true });
  await sharp({ create: { width: crop.width * 2 + gap, height: crop.height, channels: 3, background: "#888" } })
    .composite([
      { input: before, left: 0, top: 0 },
      { input: now, left: crop.width + gap, top: 0 },
    ])
    .png({ compressionLevel: 9, palette: false })
    .toFile(join(dir, file));
  console.log(`→ docs/eval/capturas/${file}`, { psnrJpeg90: await psnr(p, await jpeg(p, 90)), psnrNow: await psnr(p, after.data) });
}

const captures = process.argv.includes("--captures");
const rows: Record<string, unknown>[] = [];
for (const f of (await pdfFixtures()).filter((x) => NAMES.includes(x.name))) {
  const before: SlideImage[] = [];
  const after: SlideImage[] = [];
  const formats = { png: 0, jpeg: 0 };
  const stats: ReturnType<typeof pageColorStats>[] = [];
  let ms = 0;
  for await (const { n, pt, image } of renderPages(f.bytes, DPI)) {
    before.push({ data: await jpeg(image, 90), format: "jpeg", ...pt });
    const t = performance.now();
    if (stats.length < 3) stats.push(pageColorStats(image));
    const pic = await picture(image);
    ms += performance.now() - t;
    formats[pic.format]++;
    after.push({ ...pic, ...pt });
    if (captures && n === 1 && f.name === "large-300-pages.pdf") await capture(image, pic, { left: 140, top: 140, width: 360, height: 200 }, "pdf-a-pptx-texto-antes-despues.png");
    if (captures && n === 1 && f.name === "document-images.pdf") await capture(image, pic, { left: 640, top: 520, width: 360, height: 200 }, "pdf-a-pptx-foto-antes-despues.png");
  }
  const oldMb = buildPptx(before).length / 1048576;
  const newMb = buildPptx(after).length / 1048576;
  rows.push({ fixture: f.name, pages: before.length, dpi: DPI, formats, firstPagesStats: stats, msPerPageFormatAndEncode: Math.round(ms / before.length), deckMbJpeg90: +oldMb.toFixed(2), deckMbPerPage: +newMb.toFixed(2) });
  console.log(JSON.stringify(rows.at(-1)));
}
writeAlt("pptx-formato", {
  note: "Fase 22.9. Mazo completo con buildPptx: antes JPEG q90 en todas las páginas; ahora PNG con paleta de 16 colores (gifenc, 4 bits) si la página tiene pocos colores, si no JPEG q78. JPEG con sharp, no con el canvas del navegador.",
  rows,
});
