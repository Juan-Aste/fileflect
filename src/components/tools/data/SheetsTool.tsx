"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import type { FormatId } from "@/config/formats";
import { tools, type ToolId } from "@/config/tools";
import { field } from "@/components/ui/styles";
import { convertSpreadsheetFile, listSpreadsheetSheets, mergeSpreadsheetFiles, splitSpreadsheetFile } from "@/lib/data/client";
import { errorCode } from "@/lib/convert-error";
import { runBatch } from "@/lib/jobs";
import type { MergeOptions, SheetOptions, SheetSummary, SheetTarget, SplitOptions } from "@/lib/sheet/sheet";
import { trackTool } from "@/lib/stats-client";
import Checkbox from "../Checkbox";
import ChoiceGroup from "../ChoiceGroup";
import ToolShell from "../shell/ToolShell";
import type { ShellOutput } from "../shell/state";
import { withSheetPreviews } from "./sheetPreview";

// One tool for spreadsheets (phase 20.4b): a mode (convert, merge sheets, split
// sheets) and, to convert, "from" and "to" selectors with a swap button. Each
// of the ten tool pages (/excel-a-csv, /unir-excel...) opens its own mode and
// pair and runs exactly its old engine. Switching mode or pair keeps the files.

export type SheetMode = "convert" | "merge" | "split";
/** What the user says the files are: a group of formats, so each page keeps the files it accepted. */
export type SheetFrom = "any" | "sheets" | "excel" | "xls" | "ods" | "csv" | "json";

const froms: readonly SheetFrom[] = ["any", "sheets", "excel", "xls", "ods", "csv", "json"];
const targets: readonly SheetTarget[] = ["xlsx", "ods", "csv", "json"];
const modes: readonly SheetMode[] = ["convert", "merge", "split"];

const fromExtensions: Record<SheetFrom, readonly string[]> = {
  any: ["xlsx", "xls", "ods", "csv", "tsv"],
  sheets: ["xlsx", "xls", "ods"],
  excel: ["xlsx", "xls"],
  xls: ["xls"],
  ods: ["ods"],
  csv: ["csv", "tsv"],
  json: ["json"],
};

interface SheetPage {
  mode: SheetMode;
  from?: SheetFrom;
  to?: SheetTarget;
}
/** What each tool page opens. */
const pages = {
  "spreadsheet-converter": { mode: "convert", from: "any", to: "xlsx" },
  "excel-to-csv": { mode: "convert", from: "sheets", to: "csv" },
  "csv-to-excel": { mode: "convert", from: "csv", to: "xlsx" },
  "xls-to-xlsx": { mode: "convert", from: "xls", to: "xlsx" },
  "excel-to-ods": { mode: "convert", from: "excel", to: "ods" },
  "ods-to-excel": { mode: "convert", from: "ods", to: "xlsx" },
  "excel-to-json": { mode: "convert", from: "sheets", to: "json" },
  "json-to-excel": { mode: "convert", from: "json", to: "xlsx" },
  "merge-excel": { mode: "merge" },
  "split-excel": { mode: "split" },
} as const satisfies Record<string, SheetPage>;
export type SheetToolId = keyof typeof pages;

/** The page that stands for a pair (it names the button, the limits and the statistics). */
function pairTool(from: SheetFrom, to: SheetTarget): SheetToolId {
  for (const [id, page] of Object.entries(pages) as [SheetToolId, SheetPage][]) {
    if (page.mode === "convert" && page.from === from && page.to === to) return id;
  }
  return "spreadsheet-converter";
}
const fromOfTarget: Record<SheetTarget, SheetFrom> = { xlsx: "excel", ods: "ods", csv: "csv", json: "json" };
const targetOfFrom: Record<SheetFrom, SheetTarget> = { any: "xlsx", sheets: "xlsx", excel: "xlsx", xls: "xlsx", ods: "ods", csv: "csv", json: "json" };

const mime: Record<SheetTarget, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  csv: "text/csv;charset=utf-8",
  json: "application/json",
};
const EXT = /\.(xlsx|xls|ods|csv|tsv|json)$/i;
const baseName = (name: string) => name.replace(EXT, "") || "spreadsheet";
const sourceFormat = (name: string): FormatId => (EXT.exec(name)?.[1]?.toLowerCase() ?? "csv") as FormatId;
/** A sheet name as part of a file name. */
const safePart = (sheet: string) => sheet.replace(/[\\/:*?"<>|]+/g, "_").trim() || "sheet";

/** Picker value meaning every sheet (one CSV each, or one JSON object with a list per sheet). */
const ALL = "\u0000all";

export default function SheetsTool({ initial }: { initial: SheetToolId }) {
  const t = useTranslations("SheetTool");
  const td = useTranslations("DataTools");
  const toolTexts = useTranslations("Tools");
  const start: SheetPage = pages[initial];
  const general = initial === "spreadsheet-converter";
  const [mode, setMode] = useState<SheetMode>(start.mode);
  const [from, setFrom] = useState<SheetFrom>(start.from ?? "any");
  const [to, setTo] = useState<SheetTarget>(start.to ?? "xlsx");
  const [allSheets, setAllSheets] = useState(general);
  const [delimiter, setDelimiter] = useState<SheetOptions["delimiter"]>(",");
  const [bom, setBom] = useState(true);
  const [json, setJson] = useState<NonNullable<SheetOptions["json"]>>("objects");
  // Merge: how, the target and its options.
  const [mergeMode, setMergeMode] = useState<MergeOptions["mode"]>("sheets");
  const [mergeTo, setMergeTo] = useState<MergeOptions["to"]>("xlsx");
  const [skipHeader, setSkipHeader] = useState(true);
  const [source, setSource] = useState(false);
  // Split: what each sheet is saved as.
  const [splitTo, setSplitTo] = useState<SplitOptions["to"]>("xlsx");
  // With one workbook picked, its sheets can be chosen by name.
  const [files, setFiles] = useState<File[]>([]);
  const [sheets, setSheets] = useState<SheetSummary[] | null>(null);
  const [sheet, setSheet] = useState<string>(ALL);
  const fromId = useId();
  const toId = useId();
  const sheetId = useId();

  const file = files.length === 1 ? files[0]! : null;
  const toolId: ToolId = mode === "merge" ? "merge-excel" : mode === "split" ? "split-excel" : pairTool(from, to);
  const csvOut = mode === "convert" ? to === "csv" : mode === "split" && splitTo === "csv";
  const perSheet = mode === "convert" && (to === "csv" || to === "json");

  // Read as soon as the file is picked; until then the picker shows it is reading,
  // with the same height, so the options never move under the pointer.
  useEffect(() => {
    setSheets(null);
    if (!file || !perSheet) return;
    const controller = new AbortController();
    listSpreadsheetSheets(file, { signal: controller.signal })
      .then((list) => {
        setSheets(list);
        // The general converter keeps every sheet by default; a conversion page takes the first.
        setSheet(!general || list.length === 1 ? list[0]!.name : ALL);
      })
      // A damaged file fails again (with its message) when converted.
      .catch(() => !controller.signal.aborted && setSheets([]));
    return () => controller.abort();
  }, [file, general, perSheet]);

  const named = perSheet && !!sheets && sheets.length > 1;
  const extensions = mode === "convert" ? fromExtensions[from] : mode === "split" ? fromExtensions.sheets : fromExtensions.any;

  const delimiterOptions = (
    <>
      <ChoiceGroup
        legend={t("delimiter")}
        value={delimiter}
        onChange={setDelimiter}
        options={[
          { value: ",", label: t("delimiterComma") },
          { value: ";", label: t("delimiterSemicolon") },
          { value: "\t", label: t("delimiterTab") },
        ]}
      />
      <Checkbox checked={bom} onChange={setBom} label={t("bom")} />
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <ChoiceGroup legend={t("mode")} value={mode} onChange={setMode} options={modes.map((m) => ({ value: m, label: t(`modes.${m}`) }))} />
      {mode === "convert" && (
        <fieldset className="flex flex-wrap items-end gap-3">
          <legend className="sr-only">{td("pair")}</legend>
          <div className="flex flex-col gap-1">
            <label htmlFor={fromId} className="text-sm font-medium">
              {td("pairFrom")}
            </label>
            <select id={fromId} value={from} onChange={(e) => setFrom(e.target.value as SheetFrom)} className={`h-11 min-w-28 ${field}`}>
              {froms.map((f) => (
                <option key={f} value={f}>
                  {t(`froms.${f}`)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => {
              setFrom(fromOfTarget[to]);
              setTo(targetOfFrom[from]);
            }}
            aria-label={td("swapPair", { from: t(`targets.${targetOfFrom[from]}`), to: t(`froms.${fromOfTarget[to]}`) })}
            title={td("swap")}
            className="grid h-11 w-11 place-items-center rounded-xl border border-border-strong bg-surface text-foreground transition duration-150 hover:border-brand hover:text-brand"
          >
            <ArrowLeftRight aria-hidden="true" className="h-5 w-5" />
          </button>
          <div className="flex flex-col gap-1">
            <label htmlFor={toId} className="text-sm font-medium">
              {td("pairTo")}
            </label>
            <select id={toId} value={to} onChange={(e) => setTo(e.target.value as SheetTarget)} className={`h-11 min-w-28 ${field}`}>
              {targets.map((f) => (
                <option key={f} value={f}>
                  {t(`targets.${f}`)}
                </option>
              ))}
            </select>
          </div>
        </fieldset>
      )}
      <ToolShell
        textPreviews
        resultKey={`${mode}:${mode === "convert" ? `${from}>${to}` : mode === "merge" ? mergeTo : splitTo}`}
        input={{
          kind: "files",
          extensions: [...extensions],
          multiple: true,
          ...(mode === "merge" && {
            reorderable: true,
            // One file only makes sense to stack its own sheets.
            ready: files.length >= 2 || (files.length === 1 && mergeMode === "stack"),
          }),
          maxFileBytes: tools[toolId].limits.maxFileBytes,
        }}
        actionLabel={toolTexts(`${toolId}.action`)}
        zipName={mode === "split" ? "fileflect-sheets.zip" : `fileflect-${mode === "convert" && to === "json" ? "json" : "spreadsheets"}.zip`}
        onFilesChange={setFiles}
        options={
          <div className="flex flex-col gap-4">
            {mode === "convert" && (
              <>
                {perSheet &&
                  (file ? (
                    sheets?.length !== 0 && (
                      <div className="flex flex-col gap-1">
                        <label htmlFor={sheetId} className="text-sm font-medium">
                          {t("sheet")}
                        </label>
                        <select
                          id={sheetId}
                          value={sheets ? sheet : ""}
                          disabled={!sheets || sheets.length < 2}
                          onChange={(e) => setSheet(e.target.value)}
                          className={`h-10 max-w-sm ${field}`}
                        >
                          {!sheets && <option value="">{t("sheetLoading")}</option>}
                          {sheets?.map((s) => (
                            <option key={s.name} value={s.name}>
                              {t("sheetOption", { name: s.name, rows: s.rows })}
                            </option>
                          ))}
                          {named && <option value={ALL}>{to === "json" ? t("sheetAllJson") : t("sheetAll")}</option>}
                        </select>
                      </div>
                    )
                  ) : (
                    <Checkbox checked={allSheets} onChange={setAllSheets} label={to === "json" ? t("allSheetsJson") : t("allSheets")} />
                  ))}
                {to === "csv" && delimiterOptions}
                {to === "json" && (
                  <ChoiceGroup
                    legend={t("jsonShape")}
                    value={json}
                    onChange={setJson}
                    options={[
                      { value: "objects", label: t("jsonObjects") },
                      { value: "arrays", label: t("jsonArrays") },
                    ]}
                  />
                )}
                <p className="text-sm text-muted">{to === "json" ? t("noteJson") : perSheet ? t("noteCsv") : t("note")}</p>
              </>
            )}
            {mode === "merge" && (
              <>
                <ChoiceGroup
                  legend={t("mergeMode")}
                  value={mergeMode}
                  onChange={setMergeMode}
                  options={[
                    { value: "sheets", label: t("mergeSheets") },
                    { value: "stack", label: t("mergeStack") },
                  ]}
                />
                {mergeMode === "stack" && (
                  <>
                    <Checkbox checked={skipHeader} onChange={setSkipHeader} label={t("skipHeader")} />
                    <Checkbox checked={source} onChange={setSource} label={t("sourceColumn")} />
                  </>
                )}
                <ChoiceGroup
                  legend={t("target")}
                  value={mergeTo}
                  onChange={setMergeTo}
                  options={[
                    { value: "xlsx", label: t("targets.xlsx") },
                    { value: "ods", label: t("targets.ods") },
                  ]}
                />
                <p className="text-sm text-muted">{mergeMode === "stack" ? t("noteStack") : t("noteMerge")}</p>
              </>
            )}
            {mode === "split" && (
              <>
                <ChoiceGroup
                  legend={t("splitTarget")}
                  value={splitTo}
                  onChange={setSplitTo}
                  options={[
                    { value: "xlsx", label: t("targets.xlsx") },
                    { value: "ods", label: t("targets.ods") },
                    { value: "csv", label: t("targets.csv") },
                  ]}
                />
                {csvOut && delimiterOptions}
                <p className="text-sm text-muted">{t("noteSplit")}</p>
              </>
            )}
          </div>
        }
        process={async ({ files: input }, { signal, onProgress }) => {
          if (mode === "merge") {
            const options: MergeOptions = {
              mode: mergeMode,
              to: mergeTo,
              skipRepeatedHeader: skipHeader,
              stackedName: t("mergedSheet"),
              ...(source && { sourceColumn: t("sourceHeader") }),
            };
            const name = `${t("mergedFile")}.${mergeTo}`;
            try {
              const out = await trackTool(
                "merge-excel",
                { from: "xlsx", to: mergeTo, files: input },
                () => mergeSpreadsheetFiles(input, options),
                (result) => result.bytes.length,
              );
              return await withSheetPreviews([{ kind: "file", name, blob: new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: mime[mergeTo] }) }], signal);
            } catch (error) {
              return [{ kind: "error", name, code: errorCode(error) }];
            }
          }
          const target: SheetTarget = mode === "split" ? splitTo : to;
          const chosen = mode === "convert" && input.length === 1 && named && sheet !== ALL ? sheet : undefined;
          const results = await runBatch(
            input,
            (item, job) =>
              mode === "split"
                ? trackTool(
                    "split-excel",
                    { from: "xlsx", to: target, files: [item] },
                    () => splitSpreadsheetFile(item, { to: splitTo, delimiter, bom }, { signal: job.signal }),
                    (out) => out.reduce((sum, f) => sum + f.bytes.length, 0),
                  )
                : trackTool(
                    toolId,
                    { from: sourceFormat(item.name), to, files: [item] },
                    () =>
                      convertSpreadsheetFile(
                        item,
                        {
                          to,
                          sheets: (named ? sheet === ALL : allSheets) ? "all" : "first",
                          ...(chosen !== undefined && { sheet: chosen }),
                          delimiter,
                          bom,
                          json,
                        },
                        { signal: job.signal },
                      ),
                    (out) => out.reduce((sum, f) => sum + f.bytes.length, 0),
                  ),
            { signal, onProgress },
          );
          const used = new Set<string>();
          const outputs = results.flatMap((result, i): ShellOutput[] => {
            const base = baseName(input[i]!.name);
            if (result.status === "error") return [{ kind: "error", name: input[i]!.name, code: result.code }];
            return result.value.map((out) => {
              // One chosen sheet of a workbook is named after it too; a split always is.
              const part = out.sheet || chosen;
              const stem = part ? `${base}-${safePart(part)}` : base;
              // book.xlsx and book.ods both become book.csv: keep both in the ZIP.
              let name = `${stem}.${target}`;
              for (let n = 2; used.has(name); n++) name = `${stem}-${n}.${target}`;
              used.add(name);
              return { kind: "file", name, blob: new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: mime[target] }) };
            });
          });
          return withSheetPreviews(outputs, signal);
        }}
      />
    </div>
  );
}

export const SpreadsheetConverterTool = () => <SheetsTool initial="spreadsheet-converter" />;
export const ExcelToCsvTool = () => <SheetsTool initial="excel-to-csv" />;
export const CsvToExcelTool = () => <SheetsTool initial="csv-to-excel" />;
export const XlsToXlsxTool = () => <SheetsTool initial="xls-to-xlsx" />;
export const ExcelToOdsTool = () => <SheetsTool initial="excel-to-ods" />;
export const OdsToExcelTool = () => <SheetsTool initial="ods-to-excel" />;
export const ExcelToJsonTool = () => <SheetsTool initial="excel-to-json" />;
export const JsonToExcelTool = () => <SheetsTool initial="json-to-excel" />;
export const MergeExcelTool = () => <SheetsTool initial="merge-excel" />;
export const SplitExcelTool = () => <SheetsTool initial="split-excel" />;
