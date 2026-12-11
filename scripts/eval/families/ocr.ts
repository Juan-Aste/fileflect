// OCR, scan and PDF-to-picture families in the browser (phase 21.2c3): Image to text, OCR PDF, Scan document,
// PDF to PowerPoint and Extract images from PDF. All of them run in the page (tesseract.js, pdf.js, canvas).
// «Convertir PDF a imágenes» does not exist as a tool (there is no pdf-to-image in src/config/tools.ts);
// the closest are PDF to PowerPoint (renders every page to a picture) and Extract images.
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { collect, pick, type BrowserCase, type Output } from "../browser";
import { fromRepo, pdfFixtures, SHARED } from "../fixtures";
import type { EvalFixture, Validation } from "../lib";
import { press } from "./navegador";

const text = (b: Uint8Array) => new TextDecoder().decode(b);
const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));
const gen = (kind: EvalFixture["kind"], name: string, note: string, bytes: Uint8Array): EvalFixture => ({ kind, name, note, bytes, source: "generated" });

/** Levenshtein similarity (0..1) between the expected text and what the OCR returned, ignoring blanks/case. */
export function similarity(expected: string, got: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const a = norm(expected);
  const b = norm(got);
  if (!a.length) return b.length ? 0 : 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length]! / Math.max(a.length, b.length);
}

const ES = ["El pingüino Ñandú comió", "kiwi y papaya en enero.", "¿Cuánto cuesta? 1.250 pesos."];
const EXPECTED: Record<string, string> = {
  "ocr-es.png": ES.join("\n"),
  "ocr-es.tiff": ES.join("\n"),
  "ocr-en.jpg": "The quick brown fox\njumps over the lazy dog\nInvoice 4821 due in May",
  "ocr-zh.png": "今天天气很好\n我们去公园散步",
};

/** A page full of text (A4 at ~200 dpi, 60 lines), rendered once with sharp: the «large» OCR input. */
async function denseTextPng(): Promise<Uint8Array> {
  const lines = Array.from({ length: 60 }, (_, i) => `Linea ${i + 1}: el veloz murcielago hindu comia feliz cardillo y kiwi.`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1654" height="2339"><rect width="100%" height="100%" fill="white"/>${lines.map((l, i) => `<text x="80" y="${90 + i * 36}" font-family="DejaVu Sans, sans-serif" font-size="24" fill="#111">${l}</text>`).join("")}</svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}
const DENSE = Array.from({ length: 60 }, (_, i) => `Linea ${i + 1}: el veloz murcielago hindu comia feliz cardillo y kiwi.`).join("\n");

// ---------------------------------------------------------------- Imagen a texto

export async function imageToTextFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "ocr-es.png", "frase en español (acentos, ñ, ¿?, números), PNG limpio", join(SHARED, "ocr-es.png")),
    fromRepo("common", "ocr-en.jpg", "foto de celular en inglés (girada 2,5°, ruido, JPEG 80 %)", join(SHARED, "ocr-en.jpg")),
    fromRepo("rare", "ocr-es.tiff", "el mismo texto como TIFF de 1 bit (escáner)", join(SHARED, "ocr-es.tiff")),
    fromRepo("rare", "ocr-zh.png", "chino simplificado (hay que elegir el idioma)", join(SHARED, "ocr-zh.png")),
    fromRepo("rare", "ocr-blank.png", "imagen sin texto", join(SHARED, "ocr-blank.png")),
    gen("large", "large-dense-60-lines.png", "página A4 de 1654×2339 con 60 líneas de texto, generada", await denseTextPng()),
    corrupt("truncated.png", "PNG cortado"),
    corrupt("garbage.png", "no es un PNG"),
    gen("broken", "empty.png", "PNG de 0 bytes", new Uint8Array(0)),
  ];
}

export const imageToTextCase: BrowserCase = {
  tool: "image-to-text",
  path: "/es/imagen-a-texto",
  async drive(page, f) {
    await pick(page, [f]);
    if (f.name === "ocr-en.jpg") await page.locator("label").filter({ hasText: /^English$|^Inglés$/ }).first().click();
    if (f.name === "ocr-zh.png") await page.locator("label").filter({ hasText: "中文（简体）" }).first().click();
    return (await press(page, "Extraer texto")) ?? collect(page, 180_000);
  },
  async validate(f, [out]: Output[]): Promise<Validation> {
    const got = text(out!.bytes);
    const expected = f.name.startsWith("large") ? DENSE : EXPECTED[f.name];
    if (!expected) return { valid: got.trim().length === 0, detail: `${out!.name}, ${got.length} caracteres (esperado: vacío)` };
    const s = similarity(expected, got);
    return { valid: s >= 0.9, detail: `${out!.name}, parecido al texto real ${(s * 100).toFixed(1)} %` };
  },
};

// ---------------------------------------------------------------- OCR de PDF escaneado

async function scanPdf(pages: number): Promise<Uint8Array> {
  const png = await sharp(join(SHARED, "ocr-es.png")).jpeg({ quality: 85 }).toBuffer();
  const doc = await PDFDocument.create();
  const img = await doc.embedJpg(png);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([595, 842]);
    const w = 495;
    p.drawImage(img, { x: 50, y: 842 - 50 - (img.height * w) / img.width, width: w, height: (img.height * w) / img.width });
  }
  return doc.save();
}

export async function ocrPdfFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "scan-text.pdf", "3 págs.: escaneo en español, foto en inglés con /Rotate 90 y una página de texto digital", join(SHARED, "scan-text.pdf")),
    fromRepo("rare", "document.pdf", "PDF que ya tiene texto (no necesita OCR)", join(SHARED, "document.pdf")),
    gen("large", "large-scan-15-pages.pdf", "15 páginas escaneadas (la misma imagen en español), generado", await scanPdf(15)),
    corrupt("truncated.pdf", "PDF cortado"),
    corrupt("garbage.pdf", "no es un PDF"),
  ];
}

async function pdfTexts(bytes: Uint8Array): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const out: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items as { str?: string }[];
    out.push(items.map((i) => i.str ?? "").join(" ").replace(/\s+/g, " ").trim());
  }
  return out;
}

function ocrPdfCase(mode: "pdf" | "txt"): BrowserCase {
  return {
    tool: `ocr-pdf → ${mode === "pdf" ? "PDF con texto" : "txt"}`,
    path: "/es/ocr-pdf",
    async drive(page, f) {
      await pick(page, [f]);
      if (mode === "txt") await page.locator("label").filter({ hasText: /Solo texto|\.txt/ }).first().click();
      return (await press(page, "Reconocer texto")) ?? collect(page, 240_000);
    },
    async validate(f, [out]): Promise<Validation> {
      if (mode === "txt") {
        const got = text(out!.bytes);
        const s = f.name === "scan-text.pdf" ? Number(got.includes("papaya") && got.includes("Invoice 4821")) : f.name.startsWith("large") ? similarity(ES.join(" ").repeat(15), got) : Number(got.length > 20);
        return { valid: f.name.startsWith("large") ? s >= 0.85 : s === 1, detail: `${out!.name}, ${got.length} caracteres${f.name.startsWith("large") ? `, parecido ${(s * 100).toFixed(1)} %` : ""}` };
      }
      const pages = await pdfTexts(out!.bytes);
      const expectedPages = (await PDFDocument.load(f.bytes)).getPageCount();
      const found = pages.filter((t) => t.toLowerCase().includes("papaya") || t.includes("Invoice 4821")).length;
      const ok = pages.length === expectedPages && (f.name === "scan-text.pdf" ? pages[0]!.includes("papaya") && pages[1]!.includes("Invoice 4821") : f.name.startsWith("large") ? found >= 14 : true);
      return { valid: ok, detail: `${out!.name}: ${pages.length}/${expectedPages} páginas, ${found} con texto reconocido` };
    },
  };
}
export const ocrPdfCases = [ocrPdfCase("pdf"), ocrPdfCase("txt")];

// ---------------------------------------------------------------- Escanear documento

export async function scanDocFixtures(): Promise<EvalFixture[]> {
  const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#cfcfcf" } })
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="2300"><rect width="100%" height="100%" fill="white"/>${Array.from({ length: 30 }, (_, i) => `<text x="120" y="${110 + i * 70}" font-size="42" fill="#111" font-family="DejaVu Sans">Linea ${i + 1} del contrato de prueba</text>`).join("")}</svg>`), left: 500, top: 350 }])
    .jpeg({ quality: 88 })
    .toBuffer();
  return [
    fromRepo("common", "ocr-en.jpg", "foto de una hoja con texto, girada", join(SHARED, "ocr-en.jpg")),
    fromRepo("common", "photo.jpg", "paisaje (sin documento)", join(SHARED, "photo.jpg")),
    gen("large", "large-12mp-sheet.jpg", "foto de 4000×3000 (12 MP) con una hoja sobre fondo gris, generada", new Uint8Array(big)),
    corrupt("truncated.jpg", "JPG cortado"),
    gen("broken", "empty.jpg", "JPG de 0 bytes", new Uint8Array(0)),
  ];
}

export const scanDocCase: BrowserCase = {
  tool: "scan-document",
  path: "/es/escanear-documento",
  async drive(page, f) {
    await pick(page, [f]);
    const corner = page.getByRole("button", { name: /^Esquina superior izquierda/ });
    const alert = page.locator("main [role=alert]:not(:empty)");
    const first = await Promise.race([
      corner.waitFor({ timeout: 40_000 }).then(() => "corners" as const),
      alert.first().waitFor({ timeout: 40_000 }).then(() => "alert" as const),
    ]).catch(() => "none" as const);
    if (first === "alert") return { error: (await alert.first().innerText()).trim() };
    if (first === "none") return { error: "__timeout__ la página no mostró las esquinas ni un mensaje en 40 s" };
    return (await press(page, "Crear PDF")) ?? collect(page, 120_000);
  },
  async validate(f, [out]: Output[]): Promise<Validation> {
    const doc = await PDFDocument.load(out!.bytes);
    const size = doc.getPage(0).getSize();
    return { valid: doc.getPageCount() === 1 && [595, 842].includes(Math.round(size.width)), detail: `${out!.name}: ${doc.getPageCount()} pág., ${Math.round(size.width)}×${Math.round(size.height)} pt` };
  },
};

// ---------------------------------------------------------------- PDF a PowerPoint y Extraer imágenes de PDF

async function pdfPageCount(bytes: Uint8Array): Promise<number> {
  return (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
}

export async function pdfPictureFixtures(): Promise<EvalFixture[]> {
  const all = await pdfFixtures();
  const pick2 = (n: string) => all.find((f) => f.name === n)!;
  return [pick2("document.pdf"), pick2("document-images.pdf"), pick2("large-300-pages.pdf"), pick2("large-12-photos.pdf"), pick2("scan.pdf"), pick2("form-xfa.pdf"), pick2("broken-truncated.pdf"), pick2("broken-garbage.pdf")];
}

export const pdfToPptxCase: BrowserCase = {
  tool: "pdf-to-powerpoint",
  path: "/es/pdf-a-powerpoint",
  async drive(page, f) {
    await pick(page, [f]);
    return (await press(page, "Convertir a PowerPoint")) ?? collect(page, f.kind === "large" ? 420_000 : 120_000);
  },
  async validate(f, [out]: Output[]): Promise<Validation> {
    const files = unzipSync(out!.bytes);
    const slides = Object.keys(files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length;
    const expected = await pdfPageCount(f.bytes);
    return { valid: slides === expected, detail: `${out!.name}: ${slides} diapositivas de ${expected} páginas, ${(out!.bytes.length / 1024 / 1024).toFixed(1)} MB` };
  },
};

export const extractImagesCase: BrowserCase = {
  tool: "extract-pdf-images",
  path: "/es/extraer-imagenes-pdf",
  async drive(page, f) {
    await pick(page, [f]);
    return (await press(page, "Extraer imágenes")) ?? collect(page, 180_000);
  },
  async validate(_f, outs: Output[]): Promise<Validation> {
    const metas = await Promise.all(outs.map((o) => sharp(Buffer.from(o.bytes)).metadata().catch(() => null)));
    const bad = metas.filter((m) => !m || !m.width).length;
    return { valid: outs.length > 0 && bad === 0, detail: `${outs.length} imágenes (${metas.map((m) => (m ? `${m.format} ${m.width}×${m.height}` : "ILEGIBLE")).slice(0, 4).join(", ")}${outs.length > 4 ? "…" : ""})` };
  },
};
