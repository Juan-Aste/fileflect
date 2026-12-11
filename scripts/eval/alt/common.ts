// Shared helper for the phase 21.6a measurements: raw results go to
// docs/eval/resultados/alternativas-<name>.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../fixtures";

export function writeAlt(name: string, data: Record<string, unknown>) {
  const dir = join(ROOT, "docs", "eval", "resultados");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `alternativas-${name}.json`);
  writeFileSync(path, `${JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, ...data }, null, 2)}\n`);
  console.log(`→ ${path.slice(ROOT.length + 1)}`);
}
