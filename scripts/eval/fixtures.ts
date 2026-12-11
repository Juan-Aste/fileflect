// Fixtures of the bench. Small ones are committed in tests/fixtures/eval/;
// the large ones are built here on every run and never committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import type { EvalFixture, FixtureKind } from "./lib";

export const ROOT = join(import.meta.dirname, "..", "..");
export const SHARED = join(ROOT, "tests", "fixtures");
const EVAL = join(ROOT, "tests", "fixtures", "eval");

const rel = (path: string) => path.slice(ROOT.length + 1);

export function fromRepo(kind: FixtureKind, name: string, note: string, path: string): EvalFixture {
  return { kind, name, note, bytes: new Uint8Array(readFileSync(path)), source: rel(path) };
}

/** Writes a small generated fixture to tests/fixtures/eval/<dir>/ once and reuses it afterwards. */
export async function committed(dir: string, file: string, make: () => Promise<Uint8Array> | Uint8Array) {
  const path = join(EVAL, dir, file);
  if (!existsSync(path)) {
    mkdirSync(join(EVAL, dir), { recursive: true });
    writeFileSync(path, await make());
  }
  return path;
}

async function textPdf(pages: number, linesPerPage: number) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let p = 1; p <= pages; p++) {
    const page = doc.addPage([595, 842]);
    for (let l = 0; l < linesPerPage; l++) {
      page.drawText(`Fileflect eval page ${p} line ${l + 1}: the quick brown fox jumps over the lazy dog`, {
        x: 40,
        y: 800 - l * 14,
        size: 9,
        font,
      });
    }
  }
  return doc.save();
}

/** 300 pages of dense text (~0.5 MB): built on every run, not committed. */
async function largePdf(): Promise<EvalFixture> {
  const bytes = await textPdf(300, 55);
  return { kind: "large", name: "large-300-pages.pdf", note: "300 páginas de texto denso", bytes, source: "generated" };
}

async function heavyPdf(): Promise<EvalFixture> {
  // 12 photos of 3000x2000 with noise: a PDF of several MB that compression has to chew on.
  const doc = await PDFDocument.create();
  for (let i = 0; i < 12; i++) {
    const noise = Buffer.alloc(3000 * 2000 * 3);
    for (let j = 0; j < noise.length; j++) noise[j] = (j * 31 + i * 17 + ((j >> 3) % 251)) & 255;
    const jpg = await sharp(noise, { raw: { width: 3000, height: 2000, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
    const image = await doc.embedJpg(jpg);
    const page = doc.addPage([image.width / 4, image.height / 4]);
    page.drawImage(image, { x: 0, y: 0, width: image.width / 4, height: image.height / 4 });
  }
  const bytes = await doc.save();
  return { kind: "large", name: "large-12-photos.pdf", note: "12 fotos JPG de 3000×2000 (varios MB)", bytes, source: "generated" };
}

export async function pdfFixtures(): Promise<EvalFixture[]> {
  const common = fromRepo("common", "document.pdf", "3 páginas de texto (pdf-lib)", join(SHARED, "document.pdf"));
  const images = fromRepo("common", "document-images.pdf", "2 páginas con una foto JPG de 640×480", join(SHARED, "document-images.pdf"));
  const scan = fromRepo("rare", "scan.pdf", "una página que es solo una imagen, sin texto (escaneo)", join(SHARED, "scan.pdf"));
  const xfa = fromRepo("rare", "form-xfa.pdf", "formulario con XFA (variante poco común)", join(SHARED, "form-xfa.pdf"));
  const form = fromRepo("rare", "form-sample.pdf", "formulario AcroForm de 2 páginas con todos los campos", join(SHARED, "form-sample.pdf"));

  const doc = readFileSync(join(SHARED, "document.pdf"));
  const truncated = await committed("pdf", "broken-truncated.pdf", () => new Uint8Array(doc.subarray(0, Math.floor(doc.length / 2))));
  const garbage = await committed("pdf", "broken-garbage.pdf", () => new TextEncoder().encode("%PDF-1.7\nthis is not a pdf at all\n"));
  return [
    common,
    images,
    await largePdf(),
    await heavyPdf(),
    scan,
    xfa,
    form,
    fromRepo("broken", "broken-truncated.pdf", "document.pdf cortado a la mitad (sin xref)", truncated),
    fromRepo("broken", "broken-garbage.pdf", "empieza con %PDF pero no es un PDF", garbage),
  ];
}

/** Images for «Imágenes a PDF». */
export async function imageFixtures(): Promise<EvalFixture[]> {
  const jpg = join(SHARED, "photo.jpg");
  const jpgBytes = readFileSync(jpg);
  const truncated = await committed("pdf", "broken-truncated.jpg", () => new Uint8Array(jpgBytes.subarray(0, 2000)));
  return [
    fromRepo("common", "photo.jpg", "paisaje JPG de 1000×750", jpg),
    fromRepo("rare", "photo-alpha.png", "PNG con transparencia", join(SHARED, "photo-alpha.png")),
    fromRepo("broken", "broken-truncated.jpg", "photo.jpg cortada a 2 KB", truncated),
  ];
}

/** A fixture made of text (generated or built in memory). */
export function textFixture(kind: FixtureKind, name: string, note: string, text: string, source = "generated"): EvalFixture {
  return { kind, name, note, bytes: new TextEncoder().encode(text), source };
}
