// SEO inventory of phase 20.0a: every indexable page grouped by type, crossed
// with the Search Console export of 2026-11-27, with the keep/drop decision
// of the criterion in PLAN.md (20.0). Does not change the site. Usage:
//   npx vite-node --config vitest.config.ts scripts/seo/inventory.ts > docs/seo/inventario-2026-12.md
// (vitest.config.ts supplies the @/ alias.)
// A page "group" is one page in its three indexed languages (es, en, pt):
// demand is summed over the group so the hreflang sets stay whole.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { allToolsSlugs, categorySlug, categoryEntries, publishedCategories } from "../../src/config/categories";
import { conversionPages, conversionSlug } from "../../src/config/conversion-pages";
import { creditsSlugs } from "../../src/config/credits";
import { indexedLocales, isIndexedCategory, isIndexedConversion, isIndexedTool } from "../../src/config/indexing";
import { availableTools, tools, type ToolId } from "../../src/config/tools";
import { longtailPages } from "../../src/content/longtail";
import { guidePath, guides, guidesFor, guidesSlugs } from "../../src/content/guides/meta";
import { sitemapEntries } from "../../src/lib/seo";
import type { Locale } from "../../src/i18n/routing";

const BASE = "https://fileflect.com";
const MIN_CLICKS = 1;
const MIN_IMPRESSIONS = 20;
const MIN_CATEGORY_ENTRIES = 5;

type Type = "portada" | "herramienta" | "conversión" | "long tail" | "categoría" | "guía" | "legales y otras";
const typeOrder: Type[] = ["portada", "herramienta", "conversión", "long tail", "categoría", "guía", "legales y otras"];

// Tools whose URLs the phase-20 tasks fuse into one interface (20.2a, 20.4a,
// 20.4b). In each group only the URL with most demand (or the one named by the
// plan) stays as the indexed entry.
const unifiedGroups: Record<string, { tools: ToolId[]; main?: ToolId }> = {
  "ordenar/rotar/eliminar/extraer páginas PDF (20.2a)": {
    tools: ["organize-pdf", "rotate-pdf", "delete-pdf-pages", "extract-pdf-pages"],
    main: "organize-pdf",
  },
  "conversores de datos (20.4a)": {
    tools: ["json-to-csv", "csv-to-json", "json-to-yaml", "yaml-to-json", "json-to-toml", "toml-to-json", "json-to-xml", "xml-to-json"],
  },
  "hojas de cálculo (20.4b)": {
    tools: ["spreadsheet-converter", "excel-to-csv", "csv-to-excel", "xls-to-xlsx", "excel-to-ods", "ods-to-excel", "excel-to-json", "json-to-excel"],
  },
};

interface Demand {
  clicks: number;
  impressions: number;
  /** Impression-weighted average position, 0 when there is none. */
  position: number;
}

function normalize(url: string): string {
  const path = url.replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0].replace(/\/+$/, "");
  return path || "/";
}

const rows = new Map<string, { clicks: number; impressions: number; position: number }>();
const csv = readFileSync(join(__dirname, "..", "..", "docs/seo/gsc-2026-11-27/rendimiento-paginas.csv"), "utf8").trim().split(/\r?\n/).slice(1);
for (const line of csv) {
  const parts = line.split(",");
  const position = Number(parts.pop());
  parts.pop(); // CTR
  const impressions = Number(parts.pop());
  const clicks = Number(parts.pop());
  rows.set(normalize(parts.join(",")), { clicks, impressions, position });
}

function demandOf(paths: string[]): Demand {
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const p of paths) {
    const r = rows.get(p);
    if (!r) continue;
    clicks += r.clicks;
    impressions += r.impressions;
    weighted += r.position * r.impressions;
  }
  return { clicks, impressions, position: impressions ? weighted / impressions : 0 };
}

const hasDemand = (d: Demand) => d.clicks >= MIN_CLICKS || d.impressions >= MIN_IMPRESSIONS;

interface Group {
  type: Type;
  id: string;
  label: string;
  /** Paths of the page in each indexed language where it exists. */
  paths: string[];
  /** In the sitemap today. */
  indexedNow: boolean;
  demand: Demand;
  keep: boolean;
  reason: string;
}

const groups: Group[] = [];
const pathsOf = (path: (l: Locale) => string | undefined): string[] =>
  indexedLocales.flatMap((l) => {
    const p = path(l);
    return p === undefined ? [] : [`/${l}${p}`];
  });

function add(g: Omit<Group, "demand" | "keep" | "reason"> & { keep?: boolean; reason?: string }) {
  groups.push({ keep: false, reason: "", ...g, demand: demandOf(g.paths) });
}

// --- pages that always stay (criterion 2) ---
add({ type: "portada", id: "home", label: "Portada", paths: pathsOf(() => ""), indexedNow: true, keep: true, reason: "portada (criterio 2)" });
add({
  type: "categoría",
  id: "all-tools",
  label: "Todas las herramientas",
  paths: pathsOf((l) => `/${allToolsSlugs[l]}`),
  indexedNow: true,
  keep: true,
  reason: "«Todas las herramientas» (criterio 2)",
});
for (const [id, label, slug] of [
  ["privacy", "Privacidad", () => "/privacy"],
  ["terms", "Términos", () => "/terms"],
  ["contact", "Contacto", () => "/contact"],
  ["about", "Quiénes somos", () => "/about"],
  ["credits", "Créditos", (l: Locale) => `/${creditsSlugs[l]}`],
] as const) {
  add({ type: "legales y otras", id, label, paths: pathsOf(slug), indexedNow: true, keep: true, reason: "legal, contacto o «Quiénes somos» (criterio 2)" });
}
const indexedGuideLocales = indexedLocales.filter((l) => guidesFor(l).length > 0);
add({
  type: "guía",
  id: "guides-index",
  label: "Índice de guías",
  paths: indexedGuideLocales.map((l) => `/${l}/${guidesSlugs[l]}`),
  indexedNow: true,
  keep: true,
  reason: "índice de guías (criterio 2)",
});
for (const g of guides) {
  const paths = indexedLocales.flatMap((l) => {
    const p = guidePath(g, l);
    return p ? [`/${l}${p}`] : [];
  });
  if (paths.length === 0) continue;
  add({ type: "guía", id: g.id, label: g.versions.es?.title ?? g.versions.en?.title ?? g.id, paths, indexedNow: true, keep: true, reason: "guía (criterio 2)" });
}

// --- tools (criteria 1 and 3) ---
const groupOfTool = new Map<ToolId, string>();
for (const [name, g] of Object.entries(unifiedGroups)) for (const t of g.tools) groupOfTool.set(t, name);
const toolDemand = (id: ToolId) => demandOf(pathsOf((l) => `/${tools[id].slugs[l]}`));
const mainOfGroup = new Map<string, ToolId>();
for (const [name, g] of Object.entries(unifiedGroups)) {
  const candidates = g.tools.filter(isIndexedTool);
  const best = candidates.reduce((a, b) => (toolDemand(b).impressions > toolDemand(a).impressions ? b : a));
  mainOfGroup.set(name, g.main ?? best);
}
for (const id of availableTools) {
  const info = tools[id];
  const paths = pathsOf((l) => `/${info.slugs[l]}`);
  const d = demandOf(paths);
  const unified = groupOfTool.get(id);
  let keep = true;
  let reason = "herramienta sin otra parecida indexada (criterio 3)";
  if (!isIndexedTool(id)) {
    keep = false;
    reason = hasDemand(d) ? "ya estaba en noindex (fase 19.2) pero tiene demanda: decidir en 20.0b" : "ya estaba en noindex (fase 19.2)";
  } else if (unified) {
    const main = mainOfGroup.get(unified);
    if (hasDemand(d)) reason = `tiene demanda (criterio 1); herramienta unificada: ${unified}`;
    else if (main === id) reason = `URL principal de la herramienta unificada: ${unified} (criterio 3)`;
    else {
      keep = false;
      reason = `URL secundaria sin demanda de la herramienta unificada: ${unified}; principal: ${tools[main!].slugs.es}`;
    }
  } else if (hasDemand(d)) reason = "tiene demanda (criterio 1) y es la principal de su tema (criterio 3)";
  add({ type: "herramienta", id, label: info.slugs.es, paths, indexedNow: isIndexedTool(id), keep, reason });
}

// --- template conversions ---
for (const c of conversionPages) {
  const id = `${c.from}>${c.to}`;
  const paths = pathsOf((l) => `/${conversionSlug(c, l)}`);
  const d = demandOf(paths);
  const now = isIndexedConversion(c);
  let keep = false;
  let reason = "sin demanda (≥1 clic o ≥20 impresiones)";
  if (hasDemand(d)) {
    if (now) {
      keep = true;
      reason = "tiene demanda (criterio 1)";
    } else {
      reason = "tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b";
    }
  } else if (now) reason = "indexada hoy pero sin demanda en la exportación";
  add({ type: "conversión", id, label: conversionSlug(c, "es"), paths, indexedNow: now, keep, reason });
}

// --- long tail (grouped by translations) ---
{
  const parent = new Map<string, string>();
  const find = (x: string): string => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x)!)), parent.get(x)!));
  for (const p of longtailPages) parent.set(p.id, p.id);
  for (const p of longtailPages) for (const t of Object.values(p.translations ?? {})) if (t && parent.has(t)) parent.set(find(t), find(p.id));
  const byRoot = new Map<string, typeof longtailPages>();
  for (const p of longtailPages) byRoot.set(find(p.id), [...(byRoot.get(find(p.id)) ?? []), p]);
  for (const [root, pages] of byRoot) {
    const inIndexed = pages.filter((p) => indexedLocales.includes(p.locale));
    if (inIndexed.length === 0) continue;
    const paths = inIndexed.map((p) => `/${p.locale}/${p.slug}`);
    const d = demandOf(paths);
    const keep = hasDemand(d);
    add({
      type: "long tail",
      id: root,
      label: (inIndexed.find((p) => p.locale === "es") ?? inIndexed[0]).slug,
      paths,
      indexedNow: true,
      keep,
      reason: keep ? "tiene demanda (criterio 1)" : "sin demanda (≥1 clic o ≥20 impresiones)",
    });
  }
}

// --- categories ---
for (const cat of publishedCategories) {
  const e = categoryEntries(cat);
  const n = e.tools.length + e.conversions.length;
  const paths = pathsOf((l) => `/${categorySlug(cat, l)}`);
  const d = demandOf(paths);
  const keep = hasDemand(d) || n >= MIN_CATEGORY_ENTRIES;
  add({
    type: "categoría",
    id: cat,
    label: `${categorySlug(cat, "es")} (${n} entradas)`,
    paths,
    indexedNow: isIndexedCategory(cat),
    keep,
    reason: hasDemand(d) ? (isIndexedCategory(cat) ? "tiene demanda (criterio 1)" : "tiene demanda (criterio 1) pero hoy está en noindex: decidir en 20.0b") : n >= MIN_CATEGORY_ENTRIES ? `${n} entradas (≥${MIN_CATEGORY_ENTRIES})` : `menos de ${MIN_CATEGORY_ENTRIES} entradas (${n}) y sin demanda`,
  });
}

// --- consistency with the real sitemap ---
const sitemapPaths = new Set(sitemapEntries(BASE).map((e) => normalize(e.url)));
const inventoryNow = new Set(groups.filter((g) => g.indexedNow).flatMap((g) => g.paths));
const missing = [...sitemapPaths].filter((p) => !inventoryNow.has(p));
const extra = [...inventoryNow].filter((p) => !sitemapPaths.has(p));
if (missing.length || extra.length) {
  console.error("El inventario no coincide con el sitemap", { missing: missing.slice(0, 10), extra: extra.slice(0, 10) });
  process.exit(1);
}

// --- output ---
const pct = (n: number) => n.toLocaleString("es");
const pos = (d: Demand) => (d.impressions ? d.position.toFixed(1) : "–");
const urls = (gs: Group[]) => gs.reduce((n, g) => n + g.paths.length, 0);
const now = groups.filter((g) => g.indexedNow);
const after = groups.filter((g) => g.indexedNow && g.keep);
const out: string[] = [];
out.push("# Inventario de URLs indexables (fase 20.0a, 2026-12-09)");
out.push("");
out.push(
  "Generado por `scripts/seo/inventory.ts` (`npx vite-node --config vitest.config.ts scripts/seo/inventory.ts > docs/seo/inventario-2026-12.md`) a partir del sitemap real (`src/lib/seo.ts`) y de `docs/seo/gsc-2026-11-27/rendimiento-paginas.csv`. **No cambia nada del sitio**: la tarea 20.0b aplica este resultado en `src/config/indexing.ts`.",
);
out.push("");
out.push("## Criterio (aprobado por el dueño)");
out.push("");
out.push(
  `**Queda indexada** una página si (1) tuvo al menos ${MIN_CLICKS} clic o ${MIN_IMPRESSIONS} impresiones en es/en/pt en la exportación del 2026-11-27; o (2) es la portada, «Todas las herramientas», el índice de guías, una guía, «Quiénes somos», contacto o legales; o (3) es la URL principal de una herramienta (en las herramientas unificadas de la fase 20, la de la familia con más demanda) o una herramienta que no tiene otra parecida indexada. **Sale** (pasa a \`noindex, follow\`, canonical a sí misma y fuera del sitemap, sigue respondiendo 200): las URLs de una herramienta unificada que no son la principal y no tienen demanda, las conversiones y las páginas long tail sin demanda y las categorías con menos de ${MIN_CATEGORY_ENTRIES} entradas.`,
);
out.push("");
out.push("Cómo se aplicó:");
out.push("- La unidad es la página en sus tres idiomas indexados (es, en, pt): la demanda se suma entre los tres, así los `hreflang` quedan completos y `indexing.ts` sigue decidiendo por herramienta, par o categoría, no por idioma.");
out.push("- Las herramientas unificadas son las de 20.2a (Ordenar/Rotar/Eliminar/Extraer PDF), 20.4a (conversores de datos) y 20.4b (hojas de cálculo). Dividir PDF, Unir PDF, Unir Excel y Separar Excel no se juntan por URL y quedan como herramientas independientes (criterio 3).");
out.push("- Una conversión con demanda que hoy está en `noindex` no vuelve aquí: necesita texto propio (regla de 19.2b) y sigue en la tarea 20.5b. Se lista aparte.");
out.push("- La demanda es la de una sola exportación (la del 27/11, ya en plena caída de impresiones). Una página sin demanda ahí puede ser demanda baja o mala posición: por eso las páginas que salen siguen funcionando y se pueden volver a indexar cambiando `indexing.ts`.");
out.push("");
out.push("## Totales por tipo (URLs en es + en + pt)");
out.push("");
out.push("| Tipo | Páginas hoy | URLs hoy | Páginas después | URLs después | Salen (URLs) |");
out.push("|---|---|---|---|---|---|");
for (const t of typeOrder) {
  const a = now.filter((g) => g.type === t);
  const b = after.filter((g) => g.type === t);
  if (a.length === 0) continue;
  out.push(`| ${t} | ${a.length} | ${pct(urls(a))} | ${b.length} | ${pct(urls(b))} | ${pct(urls(a) - urls(b))} |`);
}
out.push(`| **Total** | **${now.length}** | **${pct(urls(now))}** | **${after.length}** | **${pct(urls(after))}** | **${pct(urls(now) - urls(after))}** |`);
out.push("");
out.push(`Las URLs de hoy coinciden una por una con las ${sitemapPaths.size} del sitemap (el script falla si no). Fuera de este recuento ya hay páginas en \`noindex\` desde 19.2 (conversiones, 4 herramientas, categorías chicas) y todo fr/zh desde 20.5a.`);
out.push("");

const dropped = now.filter((g) => !g.keep);
out.push(`## Salen del índice (${dropped.length} páginas, ${pct(urls(dropped))} URLs)`);
out.push("");
for (const t of typeOrder) {
  const gs = dropped.filter((g) => g.type === t);
  if (gs.length === 0) continue;
  out.push(`### ${t} (${gs.length})`);
  out.push("");
  out.push("| Página (slug en es) | Clics | Impr. | Pos. | Motivo |");
  out.push("|---|---|---|---|---|");
  for (const g of gs.sort((a, b) => b.demand.impressions - a.demand.impressions || a.label.localeCompare(b.label))) {
    out.push(`| ${g.label} | ${g.demand.clicks} | ${g.demand.impressions} | ${pos(g.demand)} | ${g.reason} |`);
  }
  out.push("");
}

const stay = now.filter((g) => g.keep);
out.push(`## Quedan indexadas (${stay.length} páginas, ${pct(urls(stay))} URLs)`);
out.push("");
for (const t of typeOrder) {
  const gs = stay.filter((g) => g.type === t);
  if (gs.length === 0) continue;
  out.push(`### ${t} (${gs.length})`);
  out.push("");
  if (t === "guía") {
    out.push(`${gs.length} páginas (el índice y ${gs.length - 1} guías): todas quedan (criterio 2).`);
    out.push("");
    continue;
  }
  out.push("| Página (slug en es) | Clics | Impr. | Pos. | Motivo |");
  out.push("|---|---|---|---|---|");
  for (const g of gs.sort((a, b) => b.demand.impressions - a.demand.impressions || a.label.localeCompare(b.label))) {
    out.push(`| ${g.label} | ${g.demand.clicks} | ${g.demand.impressions} | ${pos(g.demand)} | ${g.reason} |`);
  }
  out.push("");
}

const waiting = groups.filter((g) => !g.indexedNow && hasDemand(g.demand) && g.type !== "herramienta");
const waitingTools = groups.filter((g) => !g.indexedNow && hasDemand(g.demand) && g.type === "herramienta");
out.push("## En `noindex` hoy con demanda (no se tocan aquí)");
out.push("");
if (waiting.length + waitingTools.length === 0) out.push("Ninguna.");
else {
  out.push("| Página (slug en es) | Tipo | Clics | Impr. | Pos. | Qué pasa |");
  out.push("|---|---|---|---|---|---|");
  for (const g of [...waiting, ...waitingTools].sort((a, b) => b.demand.impressions - a.demand.impressions)) {
    out.push(`| ${g.label} | ${g.type} | ${g.demand.clicks} | ${g.demand.impressions} | ${pos(g.demand)} | ${g.reason} |`);
  }
}
out.push("");
out.push("## Para decidir en 20.0b y 20.5b");
out.push("");
out.push("- Con el criterio (1) tal como se aprobó, las páginas de la tabla anterior que tienen demanda deberían estar indexadas. Las que son **herramientas o categorías** (`ods-a-excel`, `archivos-comprimidos`) ya tienen texto propio: 20.0b puede devolverlas al índice con solo cambiar `indexing.ts`.");
out.push("- Las **conversiones** de esa tabla no tienen texto propio (regla de 19.2b: una conversión se indexa solo con texto propio en 5 idiomas). 20.5b solo prevé tres (CSV → PDF, GIF → PDF, ODP → PDF); con el mismo criterio también califican WEBP → PDF, ODS → PDF, JPG → BMP, JPG → TIFF, TIFF → PNG, HEIC → WEBP e ICO → PDF. Decide el dueño si se amplía 20.5b.");
out.push("");
console.log(out.join("\n"));
