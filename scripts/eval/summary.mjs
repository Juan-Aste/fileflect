// Short Markdown table of a bench run (22.19, for the eval-prod workflow's $GITHUB_STEP_SUMMARY):
//   node scripts/eval/summary.mjs <dir with the family JSON files>
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Uso: node scripts/eval/summary.mjs <carpeta de resultados>");
  process.exit(1);
}

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ").slice(0, 90);

const lines = ["| Familia | Herramienta | Archivo | Resultado | ms | Detalle |", "|---|---|---|---|---:|---|"];
let files = [];
try {
  files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
} catch {
  /* no results at all */
}
for (const file of files) {
  const { family, results = [] } = JSON.parse(readFileSync(join(dir, file), "utf8"));
  for (const r of results) {
    const limited = r.error?.includes("rateLimited");
    const state = r.outcome === "ok" ? (r.validation?.valid ? "ok" : "MAL") : limited ? "429" : "error";
    lines.push(`| ${cell(family)} | ${cell(r.tool)} | ${cell(r.fixture)} | ${state} | ${r.ms} | ${cell(r.error ?? r.validation?.detail ?? "")} |`);
  }
}
console.log(files.length ? lines.join("\n") : "Sin resultados (ningún JSON en la carpeta).");
