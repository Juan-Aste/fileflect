"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import { formats, type FormatId } from "@/config/formats";
import { tools } from "@/config/tools";
import { field } from "@/components/ui/styles";
import { convertDataPair } from "@/lib/data/client";
import {
  choosePair,
  dataFormats,
  formatOfName,
  pairTool,
  pairTools,
  type DataFormat,
  type PairToolId,
} from "@/lib/data/convert-pair";
import type { Delimiter } from "@/lib/data/csv";
import ChoiceGroup from "../ChoiceGroup";
import Checkbox from "../Checkbox";
import { extensionOf } from "../shell/state";
import ToolShell from "../shell/ToolShell";
import { runTextTool } from "./textTool";

// One converter for JSON, CSV, YAML, TOML and XML (phase 20.4a): "from" and
// "to" selectors with a swap button. Each of the eight tool pages
// (/json-a-csv, /yaml-a-json...) opens its own pair and runs exactly its old
// engine; the other pairs go through JSON (see lib/data/convert-pair.ts).
// Switching the pair keeps the picked files or the pasted text.

/** Files the converter takes, of any of its formats: picking one sets the source format. */
const ACCEPTED = ["json", "csv", "tsv", "tab", "yaml", "yml", "toml", "xml", "txt"];
const isTabFile = (file: File | null) => !!file && ["tsv", "tab"].includes(extensionOf(file.name));

/** The example in the paste box: each page keeps its own, the other pairs show their source format's. */
const placeholders: Record<PairToolId, string> = {
  "json-to-csv": '[{"name": "Ana", "city": "Lima"}]',
  "csv-to-json": "name,city\nAna,Lima",
  "json-to-yaml": '{"name": "web", "ports": [80, 443]}',
  "yaml-to-json": "name: web\nports:\n  - 80\n  - 443",
  "json-to-toml": '{"title": "Demo", "owner": {"name": "Ana"}}',
  "toml-to-json": 'title = "Demo"\n\n[owner]\nname = "Ana"',
  "json-to-xml": '{"book": {"@id": "1", "title": "Rayuela"}}',
  "xml-to-json": '<book id="1">\n  <title>Rayuela</title>\n</book>',
};
const sourcePlaceholder: Record<DataFormat, string> = {
  json: placeholders["json-to-csv"],
  csv: placeholders["csv-to-json"],
  yaml: placeholders["yaml-to-json"],
  toml: placeholders["toml-to-json"],
  xml: placeholders["xml-to-json"],
};

export default function DataConvertTool({ initial }: { initial: PairToolId }) {
  const t = useTranslations("DataTools");
  const toolTexts = useTranslations("Tools");
  const [pair, setPair] = useState<[DataFormat, DataFormat]>(() => [...pairTools[initial]]);
  const [from, to] = pair;
  // CSV as the target (JSON → CSV options).
  const [outDelimiter, setOutDelimiter] = useState<Delimiter>(",");
  const [bom, setBom] = useState(true);
  const [flatten, setFlatten] = useState(true);
  // CSV as the source (CSV → JSON options).
  const [inDelimiter, setInDelimiter] = useState<Delimiter | "">("");
  const [typed, setTyped] = useState(true);
  const [nested, setNested] = useState(true);
  const fromId = useId();
  const toId = useId();
  const picked = useRef(0);

  const tool = pairTool(from, to);
  const target: FormatId = to === "csv" && outDelimiter === "\t" ? "tsv" : to;
  const label = (format: DataFormat) => formats[format].label;

  // The first files picked set the source format when their names agree on one.
  const onFilesChange = (files: File[]) => {
    const before = picked.current;
    picked.current = files.length;
    if (before > 0 || files.length === 0) return;
    const found = new Set(files.map((f) => formatOfName(f.name)));
    const [only] = found;
    if (found.size === 1 && only && only !== from) setPair((p) => choosePair(p, "from", only));
  };

  const pasteLabel = from === "json" && to === "csv" ? t("pasteJson") : from === "csv" ? t("pasteCsv") : t("paste", { format: label(from) });
  const pairKey = `${from}>${to}`;

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-wrap items-end gap-3">
        <legend className="sr-only">{t("pair")}</legend>
        <div className="flex flex-col gap-1">
          <label htmlFor={fromId} className="text-sm font-medium">
            {t("pairFrom")}
          </label>
          <select
            id={fromId}
            value={from}
            onChange={(e) => setPair((p) => choosePair(p, "from", e.target.value as DataFormat))}
            className={`h-11 min-w-28 ${field}`}
          >
            {dataFormats.map((f) => (
              <option key={f} value={f}>
                {label(f)}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setPair(([f, t]) => [t, f])}
          aria-label={t("swapPair", { from: label(from), to: label(to) })}
          title={t("swap")}
          className="grid h-11 w-11 place-items-center rounded-xl border border-border-strong bg-surface text-foreground transition duration-150 hover:border-brand hover:text-brand"
        >
          <ArrowLeftRight aria-hidden="true" className="h-5 w-5" />
        </button>
        <div className="flex flex-col gap-1">
          <label htmlFor={toId} className="text-sm font-medium">
            {t("pairTo")}
          </label>
          <select
            id={toId}
            value={to}
            onChange={(e) => setPair((p) => choosePair(p, "to", e.target.value as DataFormat))}
            className={`h-11 min-w-28 ${field}`}
          >
            {dataFormats.map((f) => (
              <option key={f} value={f}>
                {label(f)}
              </option>
            ))}
          </select>
        </div>
        {!tool && <p className="basis-full text-sm text-muted">{t("viaJson", { from: label(from), to: label(to) })}</p>}
      </fieldset>
      <ToolShell
        textPreviews
        resultKey={pairKey}
        onFilesChange={onFilesChange}
        input={{
          kind: "files",
          extensions: ACCEPTED,
          multiple: true,
          maxFileBytes: tools[tool ?? initial].limits.maxFileBytes,
          paste: { label: pasteLabel, placeholder: tool ? placeholders[tool] : sourcePlaceholder[from] },
        }}
        actionLabel={tool ? toolTexts(`${tool}.action`) : t("convertTo", { format: label(to) })}
        zipName={`fileflect-${formats[to].extensions[0]}.zip`}
        options={
          from === "csv" || to === "csv" ? (
            <div className="flex flex-col gap-4">
              {from === "csv" ? (
                <>
                  <ChoiceGroup
                    legend={t("delimiter")}
                    value={inDelimiter}
                    onChange={setInDelimiter}
                    options={[
                      { value: "", label: t("auto") },
                      { value: ",", label: t("comma") },
                      { value: ";", label: t("semicolon") },
                      { value: "\t", label: t("tab") },
                    ]}
                  />
                  <Checkbox checked={typed} onChange={setTyped} label={t("typed")} />
                  <Checkbox checked={nested} onChange={setNested} label={t("nested")} />
                </>
              ) : (
                <>
                  <ChoiceGroup
                    legend={t("delimiter")}
                    value={outDelimiter}
                    onChange={setOutDelimiter}
                    options={[
                      { value: ",", label: t("comma") },
                      { value: ";", label: t("semicolon") },
                      { value: "\t", label: t("tab") },
                    ]}
                  />
                  <Checkbox checked={flatten} onChange={setFlatten} label={t("flatten")} />
                  <Checkbox checked={bom} onChange={setBom} label={t("bom")} />
                </>
              )}
            </div>
          ) : undefined
        }
        process={(input, context) => {
          // A composed pair counts in the stats as the tool of its first step.
          const statsTool = tool ?? pairTool(from, "json") ?? pairTool("json", to) ?? initial;
          return runTextTool(input, context, {
            tool: statsTool,
            from: (file) => (from === "csv" && isTabFile(file) ? "tsv" : from),
            to: target,
            pastedName: `data.${formats[from].extensions[0]}`,
            convert: (source, job) =>
              convertDataPair(
                from,
                to,
                source,
                {
                  toCsv: { delimiter: outDelimiter, bom, flatten },
                  // A .tsv file is tab-separated even when the user left "detect" on.
                  fromCsv: { delimiter: inDelimiter || (source instanceof File && isTabFile(source) ? "\t" : ""), typed, nested },
                },
                job,
              ),
          });
        }}
      />
    </div>
  );
}

export const JsonToCsvTool = () => <DataConvertTool initial="json-to-csv" />;
export const CsvToJsonTool = () => <DataConvertTool initial="csv-to-json" />;
export const JsonToYamlTool = () => <DataConvertTool initial="json-to-yaml" />;
export const YamlToJsonTool = () => <DataConvertTool initial="yaml-to-json" />;
export const JsonToTomlTool = () => <DataConvertTool initial="json-to-toml" />;
export const TomlToJsonTool = () => <DataConvertTool initial="toml-to-json" />;
export const JsonToXmlTool = () => <DataConvertTool initial="json-to-xml" />;
export const XmlToJsonTool = () => <DataConvertTool initial="xml-to-json" />;
