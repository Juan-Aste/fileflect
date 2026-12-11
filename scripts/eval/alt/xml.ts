// Phase 21.6a: the real nesting limit of JSON → XML (src/lib/data/xml.ts) and
// what changes with the builder's own option or with another library.
//
// xmlbuilder2 is NOT a project dependency; install it apart:
//   mkdir -p /tmp/eval-alt && cd /tmp/eval-alt && npm init -y && npm install xmlbuilder2@5.1.1
// Run: ALT_DIR=/tmp/eval-alt npx vite-node --config vitest.config.ts scripts/eval/alt/xml.ts
import { createRequire } from "node:module";
import { join } from "node:path";
import { XMLBuilder, XMLParser, XMLValidator } from "fast-xml-parser";
import { jsonToXml, xmlToJson } from "@/lib/data/xml";
import { writeAlt } from "./common";

const ALT_DIR = process.env.ALT_DIR ?? "/tmp/eval-alt";

/** Same shape as rare-nested.json in families/datos.ts: {deep: {level, child: {...}}}. */
function nested(depth: number) {
  let v: unknown = { leaf: "ñandú 🦜" };
  for (let i = 0; i < depth; i++) v = { level: i, child: v };
  return { deep: v };
}

const works = (fn: () => unknown) => {
  try {
    fn();
    return true;
  } catch {
    return false;
  }
};

/** Largest depth in [1, max] for which `fn(depth)` works (it is monotonic). */
function limit(fn: (depth: number) => unknown, max = 5000) {
  let lo = 0;
  let hi = max;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (works(() => fn(mid))) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const builderOptions = { ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text", format: true, indentBy: "  ", suppressEmptyNode: true };
const timed = <T>(fn: () => T) => {
  const t = performance.now();
  const out = fn();
  return { ms: Math.round((performance.now() - t) * 10) / 10, out };
};

const rows: Record<string, unknown>[] = [];
// 1. The site as it is.
const siteLimit = limit((d) => jsonToXml(JSON.stringify(nested(d))));
let siteError = "";
try {
  jsonToXml(JSON.stringify(nested(150)));
} catch (e) {
  siteError = `${(e as Error).constructor.name}: ${(e as Error).message}`;
}
rows.push({ variant: "sitio (jsonToXml)", maxDepthOk: siteLimit, errorAt150: siteError });

// 2. Same builder with maxNestedTags raised to the site's own MAX_DEPTH (200) and beyond.
for (const maxNestedTags of [210, 1000]) {
  const b = new XMLBuilder({ ...builderOptions, maxNestedTags });
  const lim = limit((d) => b.build(nested(d)), 3000);
  const deep = timed(() => b.build(nested(Math.min(lim, 1000))));
  const valid = XMLValidator.validate(deep.out) === true;
  rows.push({ variant: `fast-xml-builder con maxNestedTags: ${maxNestedTags}`, maxDepthOk: lim, msAtLimit: deep.ms, outputValid: valid });
}

// 3. The way back: XML → JSON of the site uses XMLParser, whose maxNestedTags is also 100 by default.
const deepXml = (d: number) => new XMLBuilder({ ...builderOptions, maxNestedTags: 10_000 }).build(nested(d)) as string;
rows.push({ variant: "sitio (xmlToJson), vuelta", maxDepthOk: limit((d) => xmlToJson(deepXml(d)), 1000), note: "falla con invalidData (error limpio)" });
const p = new XMLParser({ maxNestedTags: 1000 });
rows.push({ variant: "XMLParser con maxNestedTags: 1000", maxDepthOk: limit((d) => p.parse(deepXml(d)), 2000) });

// 4. xmlbuilder2 (MIT), if installed apart.
try {
  const { create } = createRequire(join(ALT_DIR, "package.json"))("xmlbuilder2") as typeof import("xmlbuilder2");
  const build = (d: number) => create({ version: "1.0", encoding: "UTF-8" }, nested(d) as object).end({ prettyPrint: true });
  const lim = limit(build, 20_000);
  const deep = timed(() => build(Math.min(lim, 1000)));
  const big = timed(() => build(150));
  rows.push({ variant: "xmlbuilder2 5.1.1", maxDepthOk: lim, msAtDepth1000: deep.ms, msAt150: big.ms, outputValid: XMLValidator.validate(deep.out) === true });
} catch (e) {
  rows.push({ variant: "xmlbuilder2", error: `no instalado en ${ALT_DIR}: ${(e as Error).message.slice(0, 120)}` });
}

for (const r of rows) console.log(r);
writeAlt("xml", { fixture: "rare-nested.json generado con profundidad variable (families/datos.ts)", rows });
