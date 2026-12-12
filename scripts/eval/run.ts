// Evaluation bench (phase 21.2). Usage:
//   npx vite-node --config vitest.config.ts scripts/eval/run.ts [family ...]
// Writes docs/eval/resultados/<family>.json. Families: pdf, datos, hojas, subtitulos, fuentes, cad, modelos3d, comprimidos, imagenes, utilidades, pdfword, pdftablas, pdfclave.
import { imageFixtures, pdfFixtures, ROOT } from "./fixtures";
import { families as nodeFamilies } from "./families/node";
import { type Case, type EvalFixture, type EvalResult, runCase, writeResults } from "./lib";
import { imageToPdfCase, pdfCases } from "./families/pdf";

interface Family {
  groups: { cases: Case[]; fixtures: () => Promise<EvalFixture[]> }[];
}

const families: Record<string, Family> = {
  pdf: {
    groups: [
      { cases: pdfCases, fixtures: pdfFixtures },
      { cases: [imageToPdfCase], fixtures: imageFixtures },
    ],
  },
  ...nodeFamilies,
};

const wanted = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const names = wanted.length ? wanted : Object.keys(families);

for (const name of names) {
  const family = families[name];
  if (!family) {
    console.error(`Familia desconocida: ${name} (hay: ${Object.keys(families).join(", ")})`);
    process.exit(1);
  }
  const results: EvalResult[] = [];
  for (const group of family.groups) {
    const fixtures = await group.fixtures();
    for (const fixture of fixtures) {
      for (const c of group.cases) {
        if (c.applies && !c.applies(fixture)) continue;
        const r = await runCase(c, fixture);
        results.push(r);
        const mark = r.outcome === "ok" ? (r.validation?.valid ? "ok " : "MAL") : "err";
        console.log(`${mark} ${name}/${c.tool} ← ${fixture.name} (${r.ms} ms) ${r.error ?? r.validation?.detail ?? ""}`);
      }
    }
  }
  console.log(`→ ${writeResults(ROOT, name, results)}`);
}
