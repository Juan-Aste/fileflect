// PDF to Excel (phase 22.16). Runs the real engine of the tool (extractPdfTables + groupTables + writeTables, the same
// calls as PdfToExcelTool.tsx) in Node on generated PDFs whose tables have NO ruling lines (the case the engine is
// built for: it works from the position of the text) and on a bank statement with empty cells. The .xlsx that comes
// out is read back with SheetJS and every row is compared with the ground truth the PDF was drawn from.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { ConversionError } from "@/lib/convert-error";
import { extractPdfTables, groupTables } from "@/lib/pdf/tables";
import { writeTables } from "@/lib/sheet/sheet";
import { committed, fromRepo, pdfFixtures, SHARED } from "../fixtures";
import type { Case, EvalFixture, Validation } from "../lib";

type Cell = string | number | null;
type Row = Cell[];

/** Spanish number format used in the PDFs: 1.234,50. */
const es = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** What the generator draws for a cell (empty cells draw nothing). */
const shown = (c: Cell) => (c === null ? "" : typeof c === "number" ? es(c) : c);

/** Truth per fixture: the tables as drawn (page by page). */
const truth = new Map<string, Row[][]>();

const REGIONS = ["Buenos Aires", "Cordoba", "Santa Fe", "Mendoza", "Rio Negro", "Tierra del Fuego"];
const PRODUCTS = ["Yerba mate", "Aceite de oliva", "Harina", "Dulce de leche", "Vino tinto", "Agua mineral"];

function borderlessRows(): Row[] {
  const rows: Row[] = [["Region", "Producto", "Unidades", "Precio", "Total"]];
  for (let i = 0; i < 30; i++) {
    const units = 10 + ((i * 37) % 400);
    const price = 100 + ((i * 53) % 900) + (i % 4) * 0.25;
    rows.push([REGIONS[i % REGIONS.length], PRODUCTS[(i * 5) % PRODUCTS.length], units, price, Math.round(units * price * 100) / 100]);
  }
  return rows;
}

function drawRows(page: PDFPage, font: PDFFont, bold: PDFFont, rows: Row[], xs: number[], top: number, step = 18, rightAlign: number[] = [], leftHeader = false) {
  rows.forEach((row, r) => {
    const y = top - r * step;
    row.forEach((cell, c) => {
      const text = shown(cell);
      if (!text) return;
      const f = r === 0 ? bold : font;
      const w = f.widthOfTextAtSize(text, 10);
      page.drawText(text, { x: rightAlign.includes(c) && !(leftHeader && r === 0) ? xs[c] - w : xs[c], y, size: 10, font: f });
    });
  });
}

async function borderless(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  page.drawText("Ventas por region", { x: 40, y: 800, size: 18, font: bold });
  const rows = borderlessRows();
  // Numbers are right-aligned at the right edge of their column, like in a real report.
  drawRows(page, font, bold, rows, [40, 150, 330, 410, 500], 760, 18, [2, 3, 4]);
  truth.set("borderless.pdf", [rows]);
  return doc.save();
}

const MOVES = ["Compra supermercado", "Transferencia recibida", "Pago de servicios", "Extraccion cajero", "Debito automatico", "Deposito en efectivo"];

function statementRows(): Row[] {
  const rows: Row[] = [["Fecha", "Descripcion", "Debito", "Credito", "Saldo"]];
  let balance = 150000;
  for (let i = 0; i < 44; i++) {
    const amount = 500 + ((i * 7919) % 25000) + 0.5 * (i % 3);
    const credit = i % 3 === 2; // every third movement is an income: the debit cell is empty
    balance += credit ? amount : -amount;
    const day = String((i % 28) + 1).padStart(2, "0");
    rows.push([`${day}/03/2026`, MOVES[i % MOVES.length], credit ? null : amount, credit ? amount : null, Math.round(balance * 100) / 100]);
  }
  return rows;
}

/** `leftHeader`: the numbers are right-aligned but the header words start at the column edge (common in real statements). */
async function statementWith(leftHeader: boolean, name: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const rows = statementRows();
  const perPage = 24;
  const pages: Row[][] = [];
  for (let i = 1; i < rows.length; i += perPage) pages.push([rows[0], ...rows.slice(i, i + perPage)]);
  for (const [n, chunk] of pages.entries()) {
    const page = doc.addPage([595, 842]);
    page.drawText("Extracto bancario - Caja de ahorro", { x: 40, y: 800, size: 16, font: bold });
    page.drawText("Titular: Maria Gonzalez   Cuenta: 0012-3456789/0   Periodo: marzo 2026", { x: 40, y: 780, size: 9, font });
    drawRows(page, font, bold, chunk, [40, 120, 380, 450, 540], 740, 18, [2, 3, 4], leftHeader);
    page.drawText(`Pagina ${n + 1} de ${pages.length}`, { x: 250, y: 40, size: 8, font });
  }
  truth.set(name, pages);
  return doc.save();
}
const statement = () => statementWith(false, "statement.pdf");
const statementLeftHeader = () => statementWith(true, "statement-left-header.pdf");

async function twoTables(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  page.drawText("Informe trimestral", { x: 40, y: 800, size: 18, font: bold });
  page.drawText("A continuacion se detallan las ventas y los gastos del trimestre. Los importes estan en pesos.", { x: 40, y: 775, size: 10, font });
  const sales: Row[] = [["Mes", "Ventas", "Costo"], ["Enero", 120500.5, 80000], ["Febrero", 98000, 61500.75], ["Marzo", 143250.25, 90100]];
  drawRows(page, font, bold, sales, [40, 200, 320], 740, 18, [1, 2]);
  page.drawText("Los gastos fijos se mantuvieron estables respecto del trimestre anterior, salvo el alquiler.", { x: 40, y: 640, size: 10, font });
  const costs: Row[] = [["Concepto", "Monto"], ["Alquiler", 45000], ["Sueldos", 210000], ["Impuestos", 38400.5], ["Servicios", 12750]];
  drawRows(page, font, bold, costs, [40, 250], 600, 18, [1]);
  truth.set("two-tables.pdf", [sales, costs]);
  return doc.save();
}

export async function pdfTablesFixtures(): Promise<EvalFixture[]> {
  const read = (p: string) => new Uint8Array(readFileSync(p));
  const mk = async (name: string, note: string, make: () => Promise<Uint8Array>): Promise<EvalFixture> => {
    const bytes = read(await committed("pdftablas", name, make));
    // `make` only runs the first time: the truth is rebuilt on every run so the comparison never reads a stale file.
    if (!truth.has(name)) await make();
    return { kind: "common", name, note, bytes, source: `tests/fixtures/eval/pdftablas/${name}` };
  };
  const base = await pdfFixtures();
  return [
    await mk("borderless.pdf", "título + tabla de 5 columnas × 30 filas SIN líneas, números con coma decimal alineados a la derecha", borderless),
    await mk("statement.pdf", "extracto bancario de 2 páginas (44 movimientos), encabezado repetido, celdas vacías en Débito/Crédito, texto suelto arriba", statement),
    await mk("statement-left-header.pdf", "el mismo extracto, pero con los títulos de columna a la izquierda y los números alineados a la derecha", statementLeftHeader),
    await mk("two-tables.pdf", "una página con dos tablas separadas por párrafos de texto", twoTables),
    fromRepo("common", "document.pdf", "3 páginas de texto simple, sin tablas (debe dar una «tabla» por líneas)", join(SHARED, "document.pdf")),
    fromRepo("rare", "scan.pdf", "una página que es solo una imagen (sin texto)", join(SHARED, "scan.pdf")),
    ...base.filter((f) => f.name === "large-300-pages.pdf" || f.kind === "broken"),
  ];
}

const same = (a: Cell | undefined, b: Cell | undefined) => {
  const norm = (v: Cell | undefined) => (v === null || v === undefined || v === "" ? null : typeof v === "number" ? Math.round(v * 100) / 100 : String(v).trim());
  return norm(a) === norm(b);
};
const sameRow = (a: Row, b: Row) => {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) if (!same(a[i], b[i])) return false;
  return true;
};

async function openPdfJs(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  return Object.assign(await task.promise, { close: () => task.destroy() });
}

export const pdfTablesCases: Case[] = [
  {
    tool: "pdf-to-excel",
    async run(fixture) {
      // Like PdfToExcelTool: whatever pdf.js says about a file it can't open becomes `fileDamaged`.
      const doc = await openPdfJs(fixture.bytes).catch(() => {
        throw new ConversionError("fileDamaged");
      });
      let tables;
      try {
        tables = await extractPdfTables(doc, { decimal: "auto" });
      } finally {
        await doc.close();
      }
      const sheets = groupTables(tables, "page", { page: (n) => `Pagina ${n}`, table: (n) => `Tabla ${n}`, all: "Tablas" });
      const [file] = writeTables(sheets, { to: "xlsx", delimiter: ",", bom: false });
      const output = new Uint8Array(file.bytes);
      return {
        output,
        async validate(): Promise<Validation> {
          const book = XLSX.read(output, { type: "array" });
          const read: Row[][] = book.SheetNames.map((n) => XLSX.utils.sheet_to_json<Row>(book.Sheets[n], { header: 1, blankrows: false, defval: null }));
          const detected = tables.filter((t) => t.detected).length;
          const expected = truth.get(fixture.name);
          const total = read.reduce((n, s) => n + s.length, 0);
          if (!expected) return { valid: total > 0, detail: `${tables.length} tabla(s) (${detected} detectadas), ${total} filas en ${book.SheetNames.length} hoja(s) del .xlsx` };
          const wanted = expected.flat();
          const have = read.flat();
          const exact = wanted.filter((w) => have.some((h) => sameRow(h, w)));
          // Rows that match except for a few cells: how far is the closest detected row.
          const cellsOk = wanted.reduce((n, w) => {
            const best = have.reduce((m, h) => Math.max(m, w.filter((c, i) => same(h[i], c)).length), 0);
            return n + best;
          }, 0);
          const cells = wanted.reduce((n, w) => n + w.length, 0);
          const extra = have.filter((h) => !wanted.some((w) => sameRow(h, w))).length;
          const pct = Math.round((exact.length / wanted.length) * 100);
          return {
            valid: exact.length / wanted.length >= 0.9,
            detail: `${exact.length}/${wanted.length} filas idénticas a las del PDF (${pct} %), ${Math.round((cellsOk / cells) * 100)} % de las celdas en su lugar, ${extra} filas de más; ${detected} tabla(s) detectada(s) de ${expected.length} bloque(s) esperado(s)`,
          };
        },
      };
    },
  },
];
