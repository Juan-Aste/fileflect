// Spreadsheet family: convertSpreadsheet / listSheets / previewTable / mergeSpreadsheets / splitSpreadsheet
// (SheetJS) without the interface: Convertir, Unir, Separar, JSON → Excel, Excel → CSV and Excel → JSON.
// Outputs: CSV read back with papaparse, JSON with JSON.parse, XLSX/ODS opened as ZIP
// (fflate) and counted with a fresh SheetJS read. Needs SheetJS 0.20.3 (the package.json one): with
// 0.18.5 the engine reads 0 rows. The eval-prod workflow runs it on GitHub, where `npm ci` installs it.
import { join } from "node:path";
import { unzipSync } from "fflate";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { listSheets, mergeSpreadsheets, previewTable, convertSpreadsheet, splitSpreadsheet, type SheetFile, type SheetOptions, type SheetTarget } from "@/lib/sheet/sheet";
import { SHARED, committed, fromRepo } from "../fixtures";
import type { Case, EvalFixture, Validation } from "../lib";
import { readFileSync } from "node:fs";

const rows = (n: number) => Array.from({ length: n }, (_, i) => [i + 1, `Fila ${i + 1}`, i * 1.25, i % 2 === 0, `2026-01-${String((i % 28) + 1).padStart(2, "0")}`]);

function bookBytes(sheets: Record<string, unknown[][]>, type: "xlsx" | "xls" | "ods"): Uint8Array {
  const book = XLSX.utils.book_new();
  for (const [name, data] of Object.entries(sheets)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(data as never[], { dense: true }), name);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: type, compression: true }) as ArrayBuffer);
}

// ---------------------------------------------------------------- formulas and dates

/** The workbook with formulas and real date cells, and what its outputs must keep. */
const FORMULAS = "rare-formulas-dates.xlsx";
const FIRST_DATE = "2026-01-05";
const serial = (y: number, m: number, d: number) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
const formulaRows = Array.from({ length: 10 }, (_, i) => ({ day: 5 + i, qty: i + 1, price: 2.5 * (i + 1) }));
const FORMULA_TOTAL = formulaRows.reduce((s, r) => s + r.qty * r.price, 0);

/** Datos: 10 dated rows with «total = cantidad × precio» and a SUM; Resumen: a formula pointing at Datos. */
function formulasBook(): Uint8Array {
  const data: XLSX.CellObject[][] = [
    ["fecha", "cantidad", "precio", "total"].map((v) => ({ t: "s", v }) as XLSX.CellObject),
    ...formulaRows.map((r, i) => [
      { t: "n", v: serial(2026, 1, r.day), z: "yyyy-mm-dd" } as XLSX.CellObject,
      { t: "n", v: r.qty } as XLSX.CellObject,
      { t: "n", v: r.price } as XLSX.CellObject,
      { t: "n", v: r.qty * r.price, f: `B${i + 2}*C${i + 2}` } as XLSX.CellObject,
    ]),
    [{ t: "s", v: "Total" }, { t: "z" }, { t: "z" }, { t: "n", v: FORMULA_TOTAL, f: "SUM(D2:D11)" }] as XLSX.CellObject[],
  ];
  const book = XLSX.utils.book_new();
  const datos: XLSX.WorkSheet = { "!data": data, "!ref": "A1:D12" };
  const resumen: XLSX.WorkSheet = { "!data": [[{ t: "n", v: FORMULA_TOTAL, f: "Datos!D12" } as XLSX.CellObject]], "!ref": "A1:A1" };
  XLSX.utils.book_append_sheet(book, datos, "Datos");
  XLSX.utils.book_append_sheet(book, resumen, "Resumen");
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
}

const readBack = (bytes: Uint8Array) => XLSX.read(bytes, { type: "array", cellFormula: true, cellNF: true, cellDates: false });

/** For the formulas workbook: are the formulas, the SUM's value and the dates still there in this output? */
function formulaCheck(to: SheetTarget | "split", files: SheetFile[]): { ok: boolean; detail: string } {
  const text = (b: Uint8Array) => new TextDecoder().decode(b).replace(/^\uFEFF/, "");
  if (to === "json") {
    const data = JSON.parse(text(files[0]!.bytes)) as Record<string, unknown>[];
    const first = data[0]?.fecha;
    const total = data.at(-1)?.total;
    const ok = first === FIRST_DATE && total === FORMULA_TOTAL;
    return { ok, detail: `fecha «${String(first)}», total ${String(total)} (esperados ${FIRST_DATE} y ${FORMULA_TOTAL})` };
  }
  if (to === "csv") {
    const rows = Papa.parse<string[]>(text(files[0]!.bytes)).data;
    const ok = rows[1]?.[0] === FIRST_DATE && Number(rows[11]?.[3]) === FORMULA_TOTAL;
    return { ok, detail: `fecha «${rows[1]?.[0]}», total «${rows[11]?.[3]}»` };
  }
  if (to === "split") {
    const datos = readBack(files.find((f) => f.sheet === "Datos")!.bytes);
    const resumen = readBack(files.find((f) => f.sheet === "Resumen")!.bytes);
    const sum = datos.Sheets[datos.SheetNames[0]!]!.D12 as XLSX.CellObject | undefined;
    const cross = resumen.Sheets[resumen.SheetNames[0]!]!.A1 as XLSX.CellObject | undefined;
    const ok = sum?.f === "SUM(D2:D11)" && cross?.v === FORMULA_TOTAL && cross?.f === undefined;
    return { ok, detail: `Datos!D12 ${sum?.f ? `=${sum.f}` : "sin fórmula"}, Resumen!A1 = ${String(cross?.v)} ${cross?.f ? `(fórmula ${cross.f})` : "(solo valor)"}` };
  }
  const book = readBack(files[0]!.bytes);
  const sheet = book.Sheets[book.SheetNames[0]!]!;
  const sum = sheet.D12 as XLSX.CellObject | undefined;
  const date = sheet.A2 as XLSX.CellObject | undefined;
  const isDate = date?.t === "d" || (typeof date?.z === "string" && XLSX.SSF.is_date(date.z));
  const ok = /SUM\(.*D2.*D11.*\)/i.test(sum?.f ?? "") && sum?.v === FORMULA_TOTAL && isDate;
  return { ok, detail: `D12 ${sum?.f ? `=${sum.f}` : "sin fórmula"} = ${String(sum?.v)}, A2 ${isDate ? `fecha (${String(date?.z ?? date?.t)})` : "NO es fecha"}` };
}

export async function sheetFixtures(): Promise<EvalFixture[]> {
  const header = ["id", "nombre", "valor", "activo", "fecha"];
  const xlsx = join(SHARED, "spreadsheet.xlsx");
  const truncatedPath = await committed("sheet", "broken-truncated.xlsx", () => readFileSync(xlsx).subarray(0, 3000));
  const garbagePath = await committed("sheet", "broken-garbage.xls", () => new TextEncoder().encode("esto no es una planilla\n".repeat(20)));
  const multi = bookBytes({ Ventas: [header, ...rows(30)], "Año 2025": [["x"], ["ñ"]], Vacía: [[]], "Hoja con nombre largo de más": [["a", "b"], [1, 2]] }, "xlsx");
  return [
    fromRepo("common", "spreadsheet.xlsx", "XLSX de ejemplo", xlsx),
    fromRepo("common", "spreadsheet.xls", "XLS (formato viejo) de ejemplo", join(SHARED, "spreadsheet.xls")),
    fromRepo("common", "spreadsheet.ods", "ODS de ejemplo", join(SHARED, "spreadsheet.ods")),
    fromRepo("common", "table.csv", "CSV simple", join(SHARED, "table.csv")),
    // MAX_CELLS is 2.000.000: the 2M book is exactly at the limit, the next one just past it (must fail cleanly).
    { kind: "large", name: "large-1m-cells.xlsx", note: "1.000.000 de celdas: 200.000 filas × 5 columnas con encabezado (~8 MB)", bytes: bookBytes({ Datos: [header, ...rows(199_999)] }, "xlsx"), source: "generated" },
    { kind: "large", name: "large-2m-cells.xlsx", note: "2.000.000 de celdas (el tope MAX_CELLS): 400.000 filas × 5 columnas", bytes: bookBytes({ Datos: [header, ...rows(399_999)] }, "xlsx"), source: "generated" },
    { kind: "large", name: "large-over-2m-cells.xlsx", note: "2.000.005 celdas: una fila más que el tope (debe fallar con aviso)", bytes: bookBytes({ Datos: [header, ...rows(400_000)] }, "xlsx"), source: "generated" },
    { kind: "rare", name: "rare-multisheet.xlsx", note: "4 hojas: una con ñ, una vacía, nombre largo", bytes: multi, source: "generated" },
    { kind: "rare", name: FORMULAS, note: "fórmulas (B×C, SUM y una que apunta a otra hoja) y fechas reales con formato aaaa-mm-dd", bytes: formulasBook(), source: "generated" },
    fromRepo("rare", "table-excel.csv", "CSV exportado por Excel (; y coma decimal)", join(SHARED, "table-excel.csv")),
    fromRepo("common", "data.json", "JSON: lista de objetos con anidados, null y comillas", join(SHARED, "data.json")),
    { kind: "rare", name: "rare-json-sheets.json", note: "JSON de hojas: un objeto con una lista de filas por hoja", bytes: new TextEncoder().encode(JSON.stringify({ Ventas: [{ id: 1, mes: "enero", total: 10.5 }, { id: 2, mes: "febrero", total: 20 }], "Año 2025": [{ x: "ñ" }] })), source: "generated" },
    fromRepo("broken", "broken-truncated.xlsx", "XLSX cortado a 3 KB", truncatedPath),
    fromRepo("broken", "broken-garbage.xls", "texto que no es una planilla, con extensión .xls", garbagePath),
  ];
}

const countSheets = (bytes: Uint8Array, type: "array") => XLSX.read(bytes, { type }).SheetNames.length;

const isJson = (f: EvalFixture) => f.name.endsWith(".json");

function convertCase(tool: string, to: SheetTarget, extra: Partial<SheetOptions> = {}): Case {
  return {
    tool,
    applies: (f) => !isJson(f),
    async run(f) {
      const files = convertSpreadsheet(f.bytes, f.name, { to, sheets: "first", delimiter: ",", bom: false, ...extra });
      const output = files.map((x) => x.bytes);
      const check = (): Validation => {
        if (to === "csv") {
          const parsed = Papa.parse<string[]>(new TextDecoder().decode(files[0]!.bytes).replace(/^\uFEFF/, ""), { delimiter: extra.delimiter ?? "," });
          const widths = new Set(parsed.data.filter((r) => r.length > 1 || r[0] !== "").map((r) => r.length));
          const hasData = parsed.data.some((r) => r.some((c) => c !== ""));
          return { valid: hasData && widths.size <= 1, detail: `${files.length} CSV, ${parsed.data.length} filas, anchos ${[...widths].join("/")}` };
        }
        if (to === "json") {
          const data = JSON.parse(new TextDecoder().decode(files[0]!.bytes)) as unknown;
          return { valid: data !== null && typeof data === "object", detail: Array.isArray(data) ? `${data.length} registros` : `${Object.keys(data as object).length} hojas` };
        }
        const entries = Object.keys(unzipSync(files[0]!.bytes)).length;
        const sheets = countSheets(files[0]!.bytes, "array");
        return { valid: entries > 3 && sheets >= 1, detail: `${entries} partes del ZIP, ${sheets} hojas` };
      };
      return {
        output,
        async validate(): Promise<Validation> {
          const base = check();
          // The formulas check reads the default output (first sheet, comma, objects).
          if (f.name !== FORMULAS || Object.keys(extra).length) return base;
          const formulas = formulaCheck(to, files);
          return { valid: base.valid && formulas.ok, detail: `${base.detail}; ${formulas.detail}` };
        },
      };
    },
  };
}

/** The second file every «Unir» case adds (a CSV: formats mixed, like a person would). */
const otherFile = () => ({ name: "table.csv", bytes: new Uint8Array(readFileSync(join(SHARED, "table.csv"))) });

const firstSheetRows = (bytes: Uint8Array) => {
  const book = XLSX.read(bytes, { type: "array" });
  return XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]!]!, { header: 1, blankrows: false });
};

/** Unir: every sheet of the fixture plus table.csv in one workbook (the page's default mode). */
const mergeSheetsCase: Case = {
  tool: "merge-excel (una hoja por hoja)",
  applies: (f) => !isJson(f),
  async run(f) {
    const sources = listSheets(f.bytes, f.name).length;
    const out = mergeSpreadsheets([{ name: f.name, bytes: f.bytes }, otherFile()], { mode: "sheets", to: "xlsx", skipRepeatedHeader: true, stackedName: "Unidas" });
    return {
      output: out.bytes,
      async validate(): Promise<Validation> {
        const book = XLSX.read(out.bytes, { type: "array" });
        return { valid: book.SheetNames.length === sources + 1, detail: `${book.SheetNames.length} hojas (esperadas ${sources + 1}): ${book.SheetNames.slice(0, 6).join(", ")}` };
      },
    };
  },
};

/** Unir apilando: the fixture twice, header kept once, with a column naming the source. */
const mergeStackCase: Case = {
  tool: "merge-excel (apilar, encabezado una vez)",
  applies: (f) => !isJson(f),
  async run(f) {
    const summaries = listSheets(f.bytes, f.name);
    const out = mergeSpreadsheets(
      [
        { name: `a-${f.name}`, bytes: f.bytes },
        { name: `b-${f.name}`, bytes: f.bytes },
      ],
      { mode: "stack", to: "xlsx", skipRepeatedHeader: true, sourceColumn: "archivo", stackedName: "Unidas" },
    );
    return {
      output: out.bytes,
      async validate(): Promise<Validation> {
        const got = firstSheetRows(out.bytes);
        const header = got[0]?.[0];
        // Exact only with one sheet: two copies minus the repeated header.
        const expected = summaries.length === 1 ? 2 * summaries[0]!.rows - 1 : undefined;
        const ok = header === "archivo" && got.length > 0 && (expected === undefined || got.length === expected);
        return { valid: ok, detail: `${got.length} filas${expected !== undefined ? ` (esperadas ${expected})` : ""}, primera columna «${String(header)}»` };
      },
    };
  },
};

/** Separar: one file per sheet. */
function splitCase(to: "xlsx" | "csv"): Case {
  return {
    tool: `split-excel → ${to}`,
    applies: (f) => !isJson(f),
    async run(f) {
      const names = listSheets(f.bytes, f.name).map((s) => s.name);
      const files = splitSpreadsheet(f.bytes, f.name, { to, delimiter: ",", bom: false });
      return {
        output: files.map((x) => x.bytes),
        async validate(): Promise<Validation> {
          let opened = 0;
          for (const file of files) {
            if (to === "csv") opened += Papa.parse(new TextDecoder().decode(file.bytes)).data.length > 0 ? 1 : 0;
            else opened += XLSX.read(file.bytes, { type: "array" }).SheetNames.length === 1 ? 1 : 0;
          }
          const base = { valid: files.length === names.length && opened === files.length, detail: `${files.length} archivos (hojas: ${names.length}), ${opened} se abren` };
          if (f.name !== FORMULAS || to !== "xlsx") return base;
          const extra = formulaCheck("split", files);
          return { valid: base.valid && extra.ok, detail: `${base.detail}; ${extra.detail}` };
        },
      };
    },
  };
}

export const sheetCases: Case[] = [
  convertCase("sheet-to-csv", "csv"),
  convertCase("sheet-to-csv-semicolon-bom", "csv", { delimiter: ";", bom: true }),
  convertCase("sheet-to-csv-all-sheets", "csv", { sheets: "all" }),
  convertCase("sheet-to-json", "json"),
  convertCase("sheet-to-json-arrays", "json", { json: "arrays", sheets: "all" }),
  convertCase("sheet-to-xlsx", "xlsx"),
  convertCase("sheet-to-ods", "ods"),
  mergeSheetsCase,
  mergeStackCase,
  splitCase("xlsx"),
  splitCase("csv"),
  {
    // JSON → Excel: the same engine reads a .json and writes the book; the result must open and keep the rows.
    tool: "json-to-excel",
    applies: isJson,
    async run(f) {
      const files = convertSpreadsheet(f.bytes, f.name, { to: "xlsx", sheets: "first", delimiter: ",", bom: false });
      return {
        output: files.map((x) => x.bytes),
        async validate(): Promise<Validation> {
          const book = XLSX.read(files[0]!.bytes, { type: "array" });
          const first = book.Sheets[book.SheetNames[0]!]!;
          const got = XLSX.utils.sheet_to_json(first, { header: 1 }).length - 1;
          const source = JSON.parse(new TextDecoder().decode(f.bytes)) as unknown;
          const list = Array.isArray(source) ? source : Object.values(source as Record<string, unknown>)[0];
          const expected = Array.isArray(list) ? list.length : 0;
          return { valid: book.SheetNames.length >= 1 && got === expected, detail: `${book.SheetNames.length} hojas, ${got} filas de datos en la primera (esperadas ${expected})` };
        },
      };
    },
  },
  {
    tool: "sheet-list-and-preview",
    applies: (f) => !isJson(f),
    async run(f) {
      const list = listSheets(f.bytes, f.name);
      const preview = previewTable(f.bytes, f.name);
      return {
        output: new TextEncoder().encode(JSON.stringify({ list, preview })),
        validate: async () => ({ valid: list.length >= 1 && preview.rows.length >= 0, detail: `${list.length} hojas, vista previa de ${preview.rows.length} filas` }),
      };
    },
  },
];

export const sheetGroups = [{ cases: sheetCases, fixtures: sheetFixtures }];
