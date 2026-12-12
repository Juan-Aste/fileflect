// Evaluation bench (phase 21.2): runs a tool's engine function on a fixture,
// measures time and memory, checks the output with an independent validator
// and writes one JSON file per family in docs/eval/resultados/.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type FixtureKind = "common" | "large" | "rare" | "broken";

export interface EvalFixture {
  kind: FixtureKind;
  /** Short name, unique inside the family. */
  name: string;
  /** What makes this file interesting (shown in the report). */
  note: string;
  bytes: Uint8Array;
  /** Where the file lives in the repo ("generated" when it is built on every run and not committed). */
  source: string;
}

export interface Validation {
  valid: boolean;
  /** What the independent validator saw (pages, size, text length...). */
  detail: string;
  /** Extra numbers of the case (WER, model bytes...), when the family measures them. */
  metrics?: Record<string, number | string>;
}

export interface EvalResult {
  tool: string;
  fixture: string;
  kind: FixtureKind;
  inputBytes: number;
  /** "ok": the engine returned something; "error": it threw. */
  outcome: "ok" | "error";
  /** Message of the error when `outcome` is "error" (first 200 chars). */
  error?: string;
  /** Does the error look like a clean, user-facing failure (ConversionError) or a raw crash? */
  cleanError?: boolean;
  ms: number;
  outputBytes?: number;
  /** Peak extra resident memory while running, in MB (sampled; rough). */
  rssDeltaMb: number;
  validation?: Validation;
}

export interface Case {
  tool: string;
  /** Which fixtures the case runs on (default: all of the group). */
  applies?(fixture: EvalFixture): boolean;
  run(fixture: EvalFixture): Promise<{ output: Uint8Array | Uint8Array[]; validate(): Promise<Validation> }>;
}

const totalBytes = (o: Uint8Array | Uint8Array[]) => (Array.isArray(o) ? o.reduce((n, b) => n + b.length, 0) : o.length);

export async function runCase(c: Case, fixture: EvalFixture): Promise<EvalResult> {
  const base = { tool: c.tool, fixture: fixture.name, kind: fixture.kind, inputBytes: fixture.bytes.length };
  const rssBefore = process.memoryUsage().rss;
  let peak = rssBefore;
  const timer = setInterval(() => (peak = Math.max(peak, process.memoryUsage().rss)), 20);
  const start = performance.now();
  try {
    const { output, validate } = await c.run(fixture);
    const ms = Math.round(performance.now() - start);
    peak = Math.max(peak, process.memoryUsage().rss);
    let validation: Validation;
    try {
      validation = await validate();
    } catch (error) {
      validation = { valid: false, detail: `validator failed: ${String(error).slice(0, 150)}` };
    }
    return { ...base, outcome: "ok", ms, outputBytes: totalBytes(output), rssDeltaMb: mb(peak - rssBefore), validation };
  } catch (error) {
    const ms = Math.round(performance.now() - start);
    const e = error as { name?: string; message?: string };
    return {
      ...base,
      outcome: "error",
      error: `${e?.name ?? "Error"}: ${e?.message ?? String(error)}`.slice(0, 200),
      cleanError: e?.name === "ConversionError",
      ms,
      rssDeltaMb: mb(peak - rssBefore),
    };
  } finally {
    clearInterval(timer);
  }
}

const mb = (bytes: number) => Math.max(0, Math.round((bytes / 1048576) * 10) / 10);

/**
 * Where the JSON go: docs/eval/resultados/, or EVAL_OUT (the eval-prod workflow, so a run against the real
 * site never overwrites the bench results of the repo).
 */
export const resultsDir = (root: string) => process.env.EVAL_OUT ?? join(root, "docs", "eval", "resultados");

/** Where screenshots go: docs/eval/capturas/, or EVAL_OUT/capturas. */
export const capturesDir = (root: string) => (process.env.EVAL_OUT ? join(process.env.EVAL_OUT, "capturas") : join(root, "docs", "eval", "capturas"));

export function writeResults(root: string, family: string, results: EvalResult[]) {
  const file = join(resultsDir(root), `${family}.json`);
  mkdirSync(dirname(file), { recursive: true });
  const doc = {
    family,
    // Date only: the file stays stable between runs of the same day.
    node: process.version,
    results,
  };
  writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
  return file;
}
