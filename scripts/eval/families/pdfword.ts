// PDF → Word (phase 22.15). Runs the real engine of the tool (`pdfToDocx`, src/lib/server/pdf-to-docx.ts) in Node
// on three generated PDFs (two columns, table, images) plus the shared ones, and checks the .docx by opening it
// with JSZip: words kept, reading order of the columns, tables and images that survive. It does NOT measure how
// the file looks in Microsoft Word (only the structure of the XML), see docs/eval/documentos.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import JSZip from "jszip";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { pdfToDocx } from "@/lib/server/pdf-to-docx";
import { committed, fromRepo, pdfFixtures, SHARED } from "../fixtures";
import type { Case, EvalFixture, Validation } from "../lib";

const LEFT = Array.from({ length: 24 }, (_, i) => `L${i + 1} columna izquierda frase numero ${i + 1} del texto`);
const RIGHT = Array.from({ length: 24 }, (_, i) => `R${i + 1} columna derecha frase numero ${i + 1} del texto`);

async function twoColumns(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let p = 0; p < 2; p++) {
    const page = doc.addPage([595, 842]);
    page.drawText("Articulo de dos columnas", { x: 40, y: 800, size: 20, font: bold });
    LEFT.forEach((t, i) => page.drawText(t, { x: 40, y: 760 - i * 26, size: 9, font }));
    RIGHT.forEach((t, i) => page.drawText(t, { x: 320, y: 760 - i * 26, size: 9, font }));
  }
  return doc.save();
}

const TABLE_ROWS = 20;
const TABLE_COLS = ["Codigo", "Producto", "Cantidad", "Precio"];

async function tablePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  page.drawText("Informe de ventas", { x: 40, y: 800, size: 20, font: bold });
  const xs = [40, 140, 320, 420];
  TABLE_COLS.forEach((c, i) => page.drawText(c, { x: xs[i], y: 760, size: 10, font: bold }));
  page.drawLine({ start: { x: 36, y: 754 }, end: { x: 520, y: 754 }, thickness: 1 });
  for (let r = 0; r < TABLE_ROWS; r++) {
    const y = 738 - r * 20;
    [`A${100 + r}`, `Producto numero ${r + 1}`, `${(r + 1) * 3}`, `${(r + 1) * 12}.50`].forEach((c, i) => page.drawText(c, { x: xs[i], y, size: 10, font }));
    page.drawLine({ start: { x: 36, y: y - 5 }, end: { x: 520, y: y - 5 }, thickness: 0.3 });
  }
  return doc.save();
}

async function imagesPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText("Folleto con imagenes", { x: 40, y: 800, size: 20, font });
  for (let i = 0; i < 3; i++) {
    const noise = Buffer.alloc(400 * 300 * 3);
    for (let j = 0; j < noise.length; j++) noise[j] = (j * 7 + i * 60 + ((j >> 4) % 200)) & 255;
    const jpg = await sharp(noise, { raw: { width: 400, height: 300, channels: 3 } }).jpeg({ quality: 80 }).toBuffer();
    const image = await doc.embedJpg(jpg);
    page.drawImage(image, { x: 40, y: 560 - i * 220, width: 240, height: 180 });
    page.drawText(`Figura ${i + 1}: texto al lado de la imagen numero ${i + 1}`, { x: 300, y: 650 - i * 220, size: 10, font });
  }
  return doc.save();
}

export async function pdfWordFixtures(): Promise<EvalFixture[]> {
  const read = (p: string) => new Uint8Array(readFileSync(p));
  const mk = async (name: string, note: string, make: () => Promise<Uint8Array>): Promise<EvalFixture> => ({
    kind: "common",
    name,
    note,
    bytes: read(await committed("pdfword", name, make)),
    source: `tests/fixtures/eval/pdfword/${name}`,
  });
  return [
    fromRepo("common", "document.pdf", "3 páginas de texto simple (línea base)", join(SHARED, "document.pdf")),
    await mk("two-columns.pdf", "2 páginas con título y dos columnas de 24 frases (L1..L24 y R1..R24)", twoColumns),
    await mk("table.pdf", "1 página con título, tabla de 4 columnas × 20 filas con líneas", tablePdf),
    await mk("images.pdf", "1 página con título, 3 fotos JPG y un texto al lado de cada una", imagesPdf),
    fromRepo("rare", "scan.pdf", "una página que es solo una imagen (sin texto)", join(SHARED, "scan.pdf")),
    // 300 pages is the tool's page cap (MAX_PAGES); built on every run by the shared fixtures.
    ...(await pdfFixtures()).filter((f) => f.name === "large-300-pages.pdf"),
  ];
}

async function pdfWords(bytes: Uint8Array): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  try {
    const words: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const items = (await page.getTextContent()).items as { str?: string }[];
      for (const t of items) words.push(...(t.str ?? "").split(/\s+/).filter(Boolean));
      page.cleanup();
    }
    return words;
  } finally {
    await task.destroy();
  }
}

/** Structure of the generated .docx, read from its XML. */
async function inspectDocx(docx: Uint8Array) {
  const zip = await JSZip.loadAsync(docx);
  const xml = await zip.file("word/document.xml")!.async("string");
  const paragraphs = xml.match(/<w:p[ >]/g)?.length ?? 0;
  const headings = xml.match(/<w:pStyle w:val="Heading/g)?.length ?? 0;
  const tables = xml.match(/<w:tbl>/g)?.length ?? 0;
  const images = Object.keys(zip.files).filter((f) => f.startsWith("word/media/")).length;
  const pageBreaks = xml.match(/<w:br w:type="page"\/>/g)?.length ?? 0;
  const text = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("\n");
  return { paragraphs, headings, tables, images, pageBreaks, text };
}

/** "separadas": all the L… come before every R… on each page; "mezcladas": they alternate. */
function columnOrder(text: string): string {
  const seq = [...text.matchAll(/\b([LR])(\d+)\b/g)].map((m) => m[1]);
  if (!seq.length) return "sin marcas";
  let changes = 0;
  for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1]) changes++;
  // Two pages with separated columns change side 3 times at most (L→R, R→L at the page break, L→R).
  return changes <= 3 ? `separadas (${changes} cambios de lado)` : `mezcladas (${changes} cambios de lado en ${seq.length} marcas)`;
}

export const pdfWordCases: Case[] = [
  {
    tool: "pdf-to-word",
    async run(fixture) {
      const output = new Uint8Array(await pdfToDocx(fixture.bytes));
      return {
        output,
        async validate(): Promise<Validation> {
          const [info, words] = [await inspectDocx(output), await pdfWords(fixture.bytes)];
          const docWords = new Set(info.text.split(/\s+/).filter(Boolean));
          const kept = words.filter((w) => docWords.has(w)).length;
          const recall = words.length ? kept / words.length : 0;
          const parts = [
            `${Math.round(recall * 100)} % de las ${words.length} palabras del PDF están en el Word`,
            `${info.paragraphs} párrafos (${info.headings} títulos), ${info.pageBreaks + 1} págs.`,
            `${info.tables} tablas reales, ${info.images} imágenes`,
          ];
          if (fixture.name === "two-columns.pdf") parts.push(`columnas ${columnOrder(info.text)}`);
          if (fixture.name === "table.pdf") parts.push(`${TABLE_ROWS + 1} filas del PDF → ${info.paragraphs} párrafos`);
          return { valid: recall >= 0.95, detail: parts.join("; ") };
        },
      };
    },
  },
];
