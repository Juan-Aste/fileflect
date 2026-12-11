// Phase 21.6a: Comprimir PDF (site engine) against other engines, on the PDF
// bench plus synthetic files with the image kinds the site skips (CMYK JPEG,
// Flate with PNG predictor, 1-bit scan), a merged file with duplicated images
// and a LibreOffice text PDF.
//
// Engines:
//  - site: compressPdf "recommended" with the bench's sharp recompressor (families/pdf.ts)
//  - qpdf (already a dependency, Apache-2.0): lossless, object streams + Flate level 9
//  - mupdf.js (AGPL-3.0): lossless, garbage collection with deduplication + compression
//  - Ghostscript 9.56 WASM (AGPL-3.0, @jspawn/ghostscript-wasm): pdfwrite /ebook (lossy, 150 DPI)
// The last two are NOT project dependencies; install them apart:
//   mkdir -p /tmp/eval-alt && cd /tmp/eval-alt && npm init -y && npm install mupdf@1.28.6 @jspawn/ghostscript-wasm@0.0.2
// LibreOffice (`soffice`) makes the office PDF; without it that file is skipped.
// Run: ALT_DIR=/tmp/eval-alt npx vite-node --config vitest.config.ts scripts/eval/alt/compress-pdf.ts
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { PDFDocument, PDFName, PDFRawStream, PDFDict } from "pdf-lib";
import sharp from "sharp";
import { pdfCases } from "../families/pdf";
import { pdfFixtures, SHARED } from "../fixtures";
import type { EvalFixture } from "../lib";
import { writeAlt } from "./common";

const ALT_DIR = process.env.ALT_DIR ?? "/tmp/eval-alt";
const altRequire = createRequire(join(ALT_DIR, "package.json"));
const nodeRequire = createRequire(import.meta.url);

// ---------- synthetic fixtures ----------
const photo = () => sharp(join(SHARED, "photo.jpg")).resize(2400, 1800, { fit: "fill" }).removeAlpha();

/** A page with one image XObject written by hand (filter, color space and parms as given). */
async function imagePdf(data: Uint8Array, width: number, height: number, entries: Record<string, unknown>) {
  const doc = await PDFDocument.create();
  const dict = doc.context.obj({ Type: "XObject", Subtype: "Image", Width: width, Height: height, ...entries }) as PDFDict;
  const ref = doc.context.register(PDFRawStream.of(dict, data));
  const page = doc.addPage([width / 4, height / 4]);
  page.node.setXObject(PDFName.of("Im0"), ref);
  const content = doc.context.register(doc.context.flateStream(`q ${width / 4} 0 0 ${height / 4} 0 0 cm /Im0 Do Q`));
  page.node.set(PDFName.of("Contents"), content);
  return doc.save();
}

async function cmykPdf() {
  const jpg = await photo().toColourspace("cmyk").jpeg({ quality: 92 }).toBuffer();
  return imagePdf(jpg, 2400, 1800, { ColorSpace: "DeviceCMYK", BitsPerComponent: 8, Filter: "DCTDecode", Decode: [1, 0, 1, 0, 1, 0, 1, 0] });
}

async function predictorPdf() {
  const { data, info } = await photo().raw().toBuffer({ resolveWithObject: true });
  const row = info.width * 3;
  // PNG "Up" filter on every row, as office suites and many PDF writers do.
  const filtered = Buffer.alloc((row + 1) * info.height);
  for (let y = 0; y < info.height; y++) {
    filtered[y * (row + 1)] = 2;
    for (let x = 0; x < row; x++) filtered[y * (row + 1) + 1 + x] = (data[y * row + x]! - (y ? data[(y - 1) * row + x]! : 0)) & 255;
  }
  const parms = { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: info.width };
  return imagePdf(deflateSync(filtered), info.width, info.height, { ColorSpace: "DeviceRGB", BitsPerComponent: 8, Filter: "FlateDecode", DecodeParms: parms });
}

async function bilevelPdf() {
  // A 300 DPI A4 "scan" of text, 1 bit per pixel, Flate (no predictor).
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2480" height="3508"><rect width="100%" height="100%" fill="#fff"/>${Array.from({ length: 70 }, (_, i) => `<text x="150" y="${200 + i * 45}" font-size="34" font-family="sans-serif">Línea ${i + 1}: el veloz murciélago hindú comía feliz cardillo y kiwi.</text>`).join("")}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).greyscale().threshold(128).raw().toBuffer({ resolveWithObject: true });
  const rowBytes = Math.ceil(info.width / 8);
  const bits = Buffer.alloc(rowBytes * info.height);
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[y * info.width + x]! > 127) bits[y * rowBytes + (x >> 3)]! |= 0x80 >> (x & 7);
  return imagePdf(deflateSync(bits), info.width, info.height, { ColorSpace: "DeviceGray", BitsPerComponent: 1, Filter: "FlateDecode" });
}

async function mergedDuplicates() {
  // The same 2-page file with a photo merged 10 times from separate loads: 10 copies of each image.
  const src = readFileSync(join(SHARED, "document-images.pdf"));
  const out = await PDFDocument.create();
  for (let i = 0; i < 10; i++) {
    const doc = await PDFDocument.load(src);
    for (const p of await out.copyPages(doc, doc.getPageIndices())) out.addPage(p);
  }
  return out.save();
}

function officePdf(): Uint8Array | null {
  try {
    const dir = mkdtempSync(join(tmpdir(), "office-"));
    execFileSync("soffice", ["--headless", "--convert-to", "pdf", "--outdir", dir, join(SHARED, "document.docx")], { stdio: "ignore", timeout: 120_000 });
    return new Uint8Array(readFileSync(join(dir, "document.pdf")));
  } catch {
    return null;
  }
}

async function fixtures(): Promise<EvalFixture[]> {
  const bench = (await pdfFixtures()).filter((f) => f.kind !== "broken" && f.name.endsWith(".pdf"));
  const gen = (name: string, note: string, bytes: Uint8Array): EvalFixture => ({ kind: "rare", name, note, bytes, source: "generated" });
  const office = officePdf();
  return [
    ...bench,
    gen("cmyk-photo.pdf", "foto 2400×1800 JPEG CMYK", await cmykPdf()),
    gen("predictor-photo.pdf", "foto 2400×1800 Flate con predictor PNG", await predictorPdf()),
    gen("bilevel-scan.pdf", "escaneo A4 300 DPI de 1 bit, Flate", await bilevelPdf()),
    gen("merged-10x.pdf", "document-images.pdf unido 10 veces (imágenes repetidas)", await mergedDuplicates()),
    ...(office ? [gen("office-docx.pdf", "document.docx exportado con LibreOffice", office)] : []),
  ];
}

// ---------- engines ----------
type Engine = (input: Uint8Array) => Promise<Uint8Array>;

const site: Engine = async (input) => {
  const c = pdfCases.find((x) => x.tool === "compress-pdf")!;
  const { output } = await c.run({ kind: "common", name: "x.pdf", note: "", bytes: input, source: "" });
  return output as Uint8Array;
};

interface Emscripten {
  callMain(args: string[]): number;
  FS: { writeFile(p: string, d: Uint8Array): void; readFile(p: string): Uint8Array };
}

const qpdf: Engine = async (input) => {
  const js = nodeRequire.resolve("@neslinesli93/qpdf-wasm");
  const m = await (nodeRequire(js) as (o: object) => Promise<Emscripten>)({ locateFile: () => join(dirname(js), "qpdf.wasm"), print: () => {}, printErr: () => {} });
  m.FS.writeFile("/in.pdf", input);
  const code = m.callMain(["--object-streams=generate", "--compress-streams=y", "--recompress-flate", "--compression-level=9", "--remove-unreferenced-resources=yes", "/in.pdf", "/out.pdf"]);
  if (code !== 0 && code !== 3) throw new Error(`qpdf exit ${code}`);
  return m.FS.readFile("/out.pdf");
};

const mupdf: Engine = async (input) => {
  const lib = (await import(/* @vite-ignore */ altRequire.resolve("mupdf"))) as typeof import("mupdf");
  const doc = lib.Document.openDocument(input, "application/pdf") as InstanceType<typeof lib.PDFDocument>;
  doc.subsetFonts();
  const out = doc.saveToBuffer("garbage=deduplicate,compress=yes,compress-images=yes,compress-fonts=yes,clean=yes");
  return new Uint8Array(out.asUint8Array());
};

const ghostscript: Engine = async (input) => {
  const dir = dirname(altRequire.resolve("@jspawn/ghostscript-wasm/package.json"));
  const create = (await import(/* @vite-ignore */ join(dir, "gs.mjs"))).default as (o: object) => Promise<Emscripten>;
  const wasm = readFileSync(join(dir, "gs.wasm"));
  // This old Emscripten build tries fetch() on a plain path in Node; hand it the instance instead.
  const instantiateWasm = (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
    void WebAssembly.instantiate(wasm, imports).then((r) => done(r.instance, r.module));
    return {};
  };
  const m = await create({ instantiateWasm, print: () => {}, printErr: () => {} });
  m.FS.writeFile("/in.pdf", input);
  const code = m.callMain(["-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dPDFSETTINGS=/ebook", "-dCompatibilityLevel=1.6", "-sOutputFile=/out.pdf", "/in.pdf"]);
  if (code !== 0) throw new Error(`gs exit ${code}`);
  return m.FS.readFile("/out.pdf");
};

const engines: Record<string, Engine> = { site, qpdf, "mupdf (sin pérdida)": mupdf, "ghostscript /ebook": ghostscript };

async function pdfjsCheck(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  try {
    const text = await (await doc.getPage(1)).getTextContent();
    return { pages: doc.numPages, page1TextItems: text.items.length };
  } finally {
    await task.destroy();
  }
}

const rows: Record<string, unknown>[] = [];
for (const f of await fixtures()) {
  const ref = await pdfjsCheck(f.bytes);
  for (const [name, engine] of Object.entries(engines)) {
    const t = performance.now();
    try {
      const out = await engine(f.bytes);
      const ms = Math.round(performance.now() - t);
      const check = await pdfjsCheck(out);
      const kept = check.pages === ref.pages && (ref.page1TextItems === 0 || check.page1TextItems > 0);
      // The site never returns something bigger; for the others the smaller of the two is what a user would get.
      rows.push({ fixture: f.name, note: f.note, engine: name, inputKb: Math.round(f.bytes.length / 1024), outputKb: Math.round(out.length / 1024), percent: Math.round((out.length / f.bytes.length) * 100), ms, pagesAndTextKept: kept });
    } catch (e) {
      rows.push({ fixture: f.name, engine: name, error: (e as Error).message.slice(0, 160) });
    }
    console.log(JSON.stringify(rows.at(-1)));
  }
}
writeAlt("compress-pdf", { note: "percent = salida / entrada; pagesAndTextKept = pdf.js abre la salida con las mismas páginas y texto en la pág. 1 si el original tenía", rows });
