// Phase 21.6a: how heavy "PDF a PowerPoint" gets per slide with other picture
// settings, and what LibreOffice's PDF import (editable text) gives instead.
// Pages are rendered with pdf.js + @napi-rs/canvas (already installed with
// pdfjs-dist) and encoded with sharp; the site renders in the browser with
// canvas.toBlob("image/jpeg", 0.9), so sizes are close but not byte-identical.
// Run: npx vite-node --config vitest.config.ts scripts/eval/alt/pptx.ts
//   (LibreOffice's `soffice` is optional: without it that row is skipped)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import sharp from "sharp";
import { pdfFixtures } from "../fixtures";
import { writeAlt } from "./common";

const SAMPLE = 12;

async function renderPages(bytes: Uint8Array, dpi: number, pages: number[]) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  const out: { rgba: Buffer; width: number; height: number }[] = [];
  try {
    for (const n of pages) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: dpi / 72 });
      const { canvas, context } = doc.canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height)) as unknown as {
        canvas: { width: number; height: number; toBuffer(mime: "raw"): Buffer };
        context: CanvasRenderingContext2D;
      };
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: context, viewport }).promise;
      out.push({ rgba: Buffer.from(context.getImageData(0, 0, canvas.width, canvas.height).data.buffer), width: canvas.width, height: canvas.height });
    }
  } finally {
    await task.destroy();
  }
  return { pages: out, total: doc.numPages };
}

const encoders: Record<string, (img: { rgba: Buffer; width: number; height: number }) => Promise<Buffer>> = {
  "jpeg q90 (sitio)": (i) => sharp(i.rgba, { raw: { width: i.width, height: i.height, channels: 4 } }).removeAlpha().jpeg({ quality: 90 }).toBuffer(),
  "jpeg q75": (i) => sharp(i.rgba, { raw: { width: i.width, height: i.height, channels: 4 } }).removeAlpha().jpeg({ quality: 75, mozjpeg: true }).toBuffer(),
  // Lossless when the page has only grays (a text page): what oxipng/@jsquash/png could do in the browser.
  "png gris sin pérdida": (i) => sharp(i.rgba, { raw: { width: i.width, height: i.height, channels: 4 } }).removeAlpha().greyscale().png({ compressionLevel: 9 }).toBuffer(),
  "png paleta 16 colores": (i) => sharp(i.rgba, { raw: { width: i.width, height: i.height, channels: 4 } }).removeAlpha().png({ palette: true, colours: 16, compressionLevel: 9 }).toBuffer(),
};

function libreOffice(bytes: Uint8Array) {
  const dir = mkdtempSync(join(tmpdir(), "pptx-"));
  writeFileSync(join(dir, "in.pdf"), bytes);
  const t = performance.now();
  try {
    execFileSync("soffice", ["--headless", "--infilter=impress_pdf_import", "--convert-to", "pptx", "--outdir", dir, join(dir, "in.pdf")], { stdio: "ignore", timeout: 600_000 });
  } catch (e) {
    return { error: (e as Error).message.slice(0, 120) };
  }
  const ms = Math.round(performance.now() - t);
  const file = join(dir, "in.pptx");
  const zip = unzipSync(new Uint8Array(readFileSync(file)));
  const slides = Object.keys(zip).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k));
  const textRuns = slides.reduce((n, k) => n + (strFromU8(zip[k]!).match(/<a:t>/g)?.length ?? 0), 0);
  const media = Object.keys(zip).filter((k) => k.startsWith("ppt/media/")).length;
  return { ms, outputKb: Math.round(statSync(file).size / 1024), slides: slides.length, editableTextRuns: textRuns, mediaFiles: media };
}

const rows: Record<string, unknown>[] = [];
const fixtures = (await pdfFixtures()).filter((f) => ["large-300-pages.pdf", "document-images.pdf", "scan.pdf", "large-12-photos.pdf"].includes(f.name));
for (const f of fixtures) {
  for (const dpi of [150, 110]) {
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const probe = getDocument({ data: f.bytes.slice(), verbosity: 0 });
    const total = (await probe.promise).numPages;
    await probe.destroy();
    const pick = Array.from({ length: Math.min(SAMPLE, total) }, (_, i) => 1 + Math.floor((i * total) / Math.min(SAMPLE, total)));
    const { pages } = await renderPages(f.bytes, dpi, pick);
    for (const [name, encode] of Object.entries(encoders)) {
      let sum = 0;
      for (const p of pages) sum += (await encode(p)).length;
      const perSlideKb = sum / pages.length / 1024;
      rows.push({ fixture: f.name, pages: total, dpi, encoder: name, sampledPages: pages.length, avgKbPerSlide: Math.round(perSlideKb), estimatedDeckMb: Math.round((perSlideKb * total) / 102.4) / 10 });
      console.log(JSON.stringify(rows.at(-1)));
    }
  }
  if (f.name !== "large-12-photos.pdf") {
    rows.push({ fixture: f.name, encoder: "LibreOffice impress_pdf_import → pptx", ...libreOffice(f.bytes) });
    console.log(JSON.stringify(rows.at(-1)));
  }
}
writeAlt("pptx", { note: `Muestra de ${SAMPLE} páginas repartidas; estimatedDeckMb = promedio × páginas (sin el XML del .pptx, que suma poco). El sitio midió 129,2 MB con large-300-pages.pdf a 150 DPI (pdf-imagenes.json).`, rows });
