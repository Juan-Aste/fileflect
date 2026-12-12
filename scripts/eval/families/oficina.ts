// Office documents → PDF (phase 21.2c2). The site sends these to Gotenberg, which runs LibreOffice
// (`/forms/libreoffice/convert`, see src/lib/server/gotenberg.ts). Gotenberg is not available in the bench
// environment (no Docker daemon), so this family runs **LibreOffice headless directly** (`soffice --convert-to pdf`),
// the same engine and the same neutral file name the route uses (`document.<ext>`). It does NOT measure
// Gotenberg's queue, HTTP hop, or its 90 s API timeout: those stay «no medible acá» (see docs/eval/README.md).
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { strToU8, zipSync } from "fflate";
import { ConversionError } from "@/lib/convert-error";
import { fromRepo, SHARED, textFixture } from "../fixtures";
import type { Case, EvalFixture, Validation } from "../lib";

const run = promisify(execFile);
const ext = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();
/** Same timeout as Gotenberg's `--api-timeout=90s` (docker-compose.yml). */
const TIMEOUT_MS = 90_000;

async function soffice(name: string, bytes: Uint8Array): Promise<Uint8Array> {
  const dir = mkdtempSync(join(tmpdir(), "eval-office-"));
  try {
    const input = join(dir, `document.${ext(name)}`);
    writeFileSync(input, bytes);
    try {
      await run(
        "soffice",
        [`-env:UserInstallation=file://${join(dir, "profile")}`, "--headless", "--convert-to", "pdf", "--outdir", join(dir, "out"), input],
        { timeout: TIMEOUT_MS, killSignal: "SIGKILL" },
      );
    } catch (error) {
      // Like the route: a timeout is a service problem (503), anything else a failed conversion (422).
      throw new ConversionError((error as { killed?: boolean }).killed ? "serviceUnavailable" : "conversionFailed");
    }
    try {
      return new Uint8Array(readFileSync(join(dir, "out", "document.pdf")));
    } catch {
      // soffice exits 0 without writing a file when it cannot read the document.
      throw new ConversionError("conversionFailed");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function checkPdf(bytes: Uint8Array): Promise<Validation> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  try {
    let chars = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      await page.getOperatorList();
      if (n <= 3) chars += ((await page.getTextContent()).items as { str?: string }[]).reduce((s, t) => s + (t.str?.length ?? 0), 0);
      page.cleanup();
    }
    return { valid: doc.numPages > 0, detail: `${doc.numPages} págs., ${chars} caracteres de texto en las primeras 3` };
  } finally {
    await task.destroy();
  }
}

// ---------------------------------------------------------------- archivos grandes (generados, no se suben)

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function bigDocx(paragraphs: number): Uint8Array {
  const body = Array.from(
    { length: paragraphs },
    (_, i) => `<w:p><w:r><w:t>Párrafo ${i + 1}: el veloz murciélago hindú comía feliz cardillo y kiwi. La cigüeña tocaba el saxofón.</w:t></w:r></w:p>`,
  ).join("");
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/document.xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`),
  });
}

function bigXlsx(rows: number): Uint8Array {
  const sheet = Array.from(
    { length: rows },
    (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i + 1}</v></c><c r="B${i + 1}" t="inlineStr"><is><t>fila ${i + 1}</t></is></c><c r="C${i + 1}"><v>${(i * 7.31) % 1000}</v></c></row>`,
  ).join("");
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    "xl/workbook.xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet}</sheetData></worksheet>`,
    ),
  });
}

export async function officeFixtures(): Promise<EvalFixture[]> {
  const docx = readFileSync(join(SHARED, "document.docx"));
  const r = (kind: "common" | "rare", name: string, note: string) => fromRepo(kind, name, note, join(SHARED, name));
  return [
    r("common", "document.docx", "Word (docx) de prueba del repo"),
    r("common", "document.doc", "Word 97 (doc)"),
    r("common", "document.odt", "OpenDocument texto"),
    r("common", "document.rtf", "RTF"),
    r("common", "spreadsheet.xlsx", "Excel (xlsx)"),
    r("common", "spreadsheet.xls", "Excel 97 (xls)"),
    r("common", "spreadsheet.ods", "OpenDocument hoja de cálculo"),
    r("common", "slides.pptx", "PowerPoint (pptx)"),
    r("common", "slides.odp", "OpenDocument presentación"),
    r("common", "table.csv", "CSV chico"),
    r("rare", "workbook.xlsx", "libro de Excel con varias hojas (fixture del repo)"),
    textFixture("rare", "rare-unicode.txt", "TXT con chino, árabe, emoji y acentos", "Línea con ñandú, café y 你好世界.\nمرحبا بالعالم 🦜\n".repeat(40)),
    { kind: "large", name: "large-docx-6000-paragraphs.docx", note: "Word de 6.000 párrafos (~100 páginas), generado", bytes: bigDocx(6000), source: "generated" },
    { kind: "large", name: "large-xlsx-50000-rows.xlsx", note: "Excel de 50.000 filas × 3 columnas, generado", bytes: bigXlsx(50_000), source: "generated" },
    textFixture(
      "large",
      "large-csv-200000-rows.csv",
      "CSV de 200.000 filas (~6 MB)",
      `id,nombre,valor\n${Array.from({ length: 200_000 }, (_, i) => `${i},fila ${i},${(i * 7.31) % 1000}`).join("\n")}`,
    ),
    fromRepo("broken", "random-as.docx", "bytes al azar con extensión .docx", join(SHARED, "corrupt", "random-as.docx")),
    { kind: "broken", name: "truncated.docx", note: "document.docx cortado a la mitad", bytes: new Uint8Array(docx.subarray(0, Math.floor(docx.length / 2))), source: "generated" },
    { kind: "broken", name: "empty.docx", note: "archivo de 0 bytes", bytes: new Uint8Array(0), source: "generated" },
  ];
}

export const officeCases: Case[] = [
  {
    tool: "office-to-pdf (LibreOffice local)",
    async run(f) {
      const pdf = await soffice(f.name, f.bytes);
      return { output: pdf, validate: () => checkPdf(pdf) };
    },
  },
];
