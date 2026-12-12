// Spreadsheet family: convertSpreadsheet / listSheets / previewTable (SheetJS) without the interface.
// Outputs: CSV read back with papaparse, JSON with JSON.parse, XLSX/ODS opened as ZIP
// (fflate) and counted with a fresh SheetJS read.
import { join } from "node:path";
import { unzipSync } from "fflate";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { listSheets, previewTable, convertSpreadsheet, type SheetOptions, type SheetTarget } from "@/lib/sheet/sheet";
import { SHARED, committed, fromRepo } from "../fixtures";
import type { Case, EvalFixture, Validation } from "../lib";
import { readFileSync } from "node:fs";

const rows = (n: number) => Array.from({ length: n }, (_, i) => [i + 1, `Fila ${i + 1}`, i * 1.25, i % 2 === 0, `2026-01-${String((i % 28) + 1).padStart(2, "0")}`]);

function bookBytes(sheets: Record<string, unknown[][]>, type: "xlsx" | "xls" | "ods"): Uint8Array {
  const book = XLSX.utils.book_new();
  for (const [name, data] of Object.entries(sheets)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(data as never[]), name);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: type }) as ArrayBuffer);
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
    { kind: "large", name: "large-200k-rows.xlsx", note: "200.000 filas × 5 columnas (~8 MB)", bytes: bookBytes({ Datos: [header, ...rows(200_000)] }, "xlsx"), source: "generated" },
    { kind: "rare", name: "rare-multisheet.xlsx", note: "4 hojas: una con ñ, una vacía, nombre largo", bytes: multi, source: "generated" },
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
      return {
        output,
        async validate(): Promise<Validation> {
          if (to === "csv") {
            const parsed = Papa.parse<string[]>(new TextDecoder().decode(files[0]!.bytes).replace(/^﻿/, ""), { delimiter: extra.delimiter ?? "," });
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
