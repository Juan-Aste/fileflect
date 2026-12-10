// Pairs of the data converter (phase 20.4a): any of JSON, CSV, YAML, TOML and
// XML to any other. The eight pairs with their own page run their engine
// directly; the rest go through JSON with the same engines (e.g. YAML → CSV
// is YAML → JSON → CSV), so a pair never needs a new parser or writer.

import type { ToolId } from "@/config/tools";
import type { CsvToJsonOptions, JsonToCsvOptions } from "./csv";

export const dataFormats = ["json", "csv", "yaml", "toml", "xml"] as const;
export type DataFormat = (typeof dataFormats)[number];

/** One engine call: from JSON to another format, or from it to JSON. */
export type DataStep = "jsonToCsv" | "csvToJson" | "jsonToYaml" | "yamlToJson" | "jsonToToml" | "tomlToJson" | "jsonToXml" | "xmlToJson";

/** The tool pages of the converter, each opening its own pair. */
export const pairTools = {
  "json-to-csv": ["json", "csv"],
  "csv-to-json": ["csv", "json"],
  "json-to-yaml": ["json", "yaml"],
  "yaml-to-json": ["yaml", "json"],
  "json-to-toml": ["json", "toml"],
  "toml-to-json": ["toml", "json"],
  "json-to-xml": ["json", "xml"],
  "xml-to-json": ["xml", "json"],
} as const satisfies Partial<Record<ToolId, readonly [DataFormat, DataFormat]>>;

export type PairToolId = keyof typeof pairTools;

const toJson: Record<Exclude<DataFormat, "json">, DataStep> = {
  csv: "csvToJson",
  yaml: "yamlToJson",
  toml: "tomlToJson",
  xml: "xmlToJson",
};
const fromJson: Record<Exclude<DataFormat, "json">, DataStep> = {
  csv: "jsonToCsv",
  yaml: "jsonToYaml",
  toml: "jsonToToml",
  xml: "jsonToXml",
};

/** The engine calls that turn `from` into `to` (empty for the same format). */
export function pairSteps(from: DataFormat, to: DataFormat): DataStep[] {
  if (from === to) return [];
  if (from === "json") return [fromJson[to as Exclude<DataFormat, "json">]];
  if (to === "json") return [toJson[from]];
  return [toJson[from], fromJson[to]];
}

/** The tool page of a pair, or null for a pair made through JSON. */
export function pairTool(from: DataFormat, to: DataFormat): PairToolId | null {
  for (const [id, [f, t]] of Object.entries(pairTools) as [PairToolId, readonly [DataFormat, DataFormat]][]) {
    if (f === from && t === to) return id;
  }
  return null;
}

/** The format a file name says it holds (`.tsv`/`.tab` are CSV with tabs), or null (e.g. `.txt`). */
export function formatOfName(name: string): DataFormat | null {
  const dot = name.lastIndexOf(".");
  const ext = dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
  if (ext === "json") return "json";
  if (ext === "csv" || ext === "tsv" || ext === "tab") return "csv";
  if (ext === "yaml" || ext === "yml") return "yaml";
  if (ext === "toml") return "toml";
  if (ext === "xml") return "xml";
  return null;
}

/** The pair after picking `value` as the source or the target: picking the other side's format swaps them. */
export function choosePair(pair: readonly [DataFormat, DataFormat], side: "from" | "to", value: DataFormat): [DataFormat, DataFormat] {
  const [from, to] = pair;
  if (side === "from") return value === to ? [to, from] : [value, to];
  return value === from ? [to, from] : [from, value];
}

export interface PairOptions {
  /** Used when CSV is the target. */
  toCsv: JsonToCsvOptions;
  /** Used when CSV is the source. */
  fromCsv: CsvToJsonOptions;
}

type Runner<I> = (step: DataStep, input: I | string, options: JsonToCsvOptions | CsvToJsonOptions | undefined) => Promise<string>;

/**
 * Converts `input` from one format to another by running its steps in order,
 * each on the previous one's JSON text. `run` calls one engine (the data
 * worker in the browser, the pure functions in tests).
 */
export async function convertPair<I>(
  from: DataFormat,
  to: DataFormat,
  input: I | string,
  options: PairOptions,
  run: Runner<I>,
  signal?: AbortSignal,
): Promise<string> {
  const steps = pairSteps(from, to);
  if (steps.length === 0) throw new Error("same format");
  let current: I | string = input;
  for (const step of steps) {
    if (signal?.aborted) throw signal.reason ?? new Error("aborted");
    const stepOptions = step === "jsonToCsv" ? options.toCsv : step === "csvToJson" ? options.fromCsv : undefined;
    current = await run(step, current, stepOptions);
  }
  return current as string;
}
