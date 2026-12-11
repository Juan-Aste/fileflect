// Phase 21.6a: does sending the operators in batches fix DXF → PDF with big
// drawings? The site's src/lib/cad/pdf.ts is copied to a temp file with only
// `page.pushOperators(...ops)` replaced by a loop of batches (src/ is not
// touched), then both versions run on drawings of 20.000 to 200.000 lines and
// the output is read back with pdf.js.
// Run: npx vite-node --config vitest.config.ts scripts/eval/alt/dxf-pdf.ts
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDxf } from "@/lib/cad/dxf";
import { drawingToPdf } from "@/lib/cad/pdf";
import { ROOT } from "../fixtures";
import { writeAlt } from "./common";

const BATCH = 5000;

async function batchedDrawingToPdf(): Promise<typeof drawingToPdf> {
  let src = readFileSync(join(ROOT, "src", "lib", "cad", "pdf.ts"), "utf8");
  const call = "page.pushOperators(...ops);";
  if (!src.includes(call)) throw new Error("src/lib/cad/pdf.ts changed: the call to patch is gone");
  src = src.replace(call, `for (let i = 0; i < ops.length; i += ${BATCH}) page.pushOperators(...ops.slice(i, i + ${BATCH}));`);
  src = src.replace('from "./dxf"', 'from "@/lib/cad/dxf"').replace('from "./options"', 'from "@/lib/cad/options"');
  const file = join(mkdtempSync(join(tmpdir(), "dxf-pdf-")), "pdf-batched.ts");
  writeFileSync(file, src);
  return ((await import(/* @vite-ignore */ file)) as { drawingToPdf: typeof drawingToPdf }).drawingToPdf;
}

/** Same generator as `cadFixtures` in families/otros.ts, with `n` lines. */
const linesDxf = (n: number) =>
  `0\nSECTION\n2\nENTITIES\n${Array.from({ length: n }, (_, i) => `0\nLINE\n8\n0\n10\n${i}\n20\n0\n11\n${i + 1}\n21\n${(i % 50) + 1}\n`).join("")}0\nENDSEC\n0\nEOF\n`;

async function readBack(data: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: data.slice(), verbosity: 0 });
  const doc = await task.promise;
  try {
    const t = performance.now();
    const ops = await (await doc.getPage(1)).getOperatorList();
    return { pages: doc.numPages, pdfjsOperators: ops.fnArray.length, pdfjsMs: Math.round(performance.now() - t) };
  } finally {
    await task.destroy();
  }
}

const batched = await batchedDrawingToPdf();
const rows: Record<string, unknown>[] = [];
for (const n of [5_000, 20_000, 50_000, 200_000]) {
  const drawing = parseDxf(linesDxf(n));
  for (const [variant, fn] of [["sitio", drawingToPdf], [`tandas de ${BATCH}`, batched]] as const) {
    const rss = process.memoryUsage().rss;
    const t = performance.now();
    try {
      const { data } = await fn(drawing, { page: "a4", title: `lines-${n}` });
      const ms = Math.round(performance.now() - t);
      rows.push({ lines: n, variant, ok: true, ms, outputKb: Math.round(data.length / 1024), rssDeltaMb: Math.round((process.memoryUsage().rss - rss) / 1e6), ...(await readBack(data)) });
    } catch (e) {
      rows.push({ lines: n, variant, ok: false, error: `${(e as Error).constructor.name}: ${(e as Error).message.slice(0, 120)}` });
    }
    console.log(rows.at(-1));
  }
}
writeAlt("dxf-pdf", { fixture: "large-20k-lines.dxf generado con 5.000–200.000 líneas (families/otros.ts)", batch: BATCH, rows });
