import { categoryEntries } from "./categories";
import type { Conversion, FormatId } from "./formats";
import type { ToolCategory, ToolId } from "./tools";
import { locales, type Locale } from "@/i18n/routing";

/**
 * Languages Google should index (phase 20.5a, decided by the owner on
 * 2026-11-27). Search Console showed French and Chinese bringing 2 of 83
 * clicks while making up a third of the "crawled, not indexed" pages; the
 * audience is Latin America. Pages in the other languages keep working and
 * linked (language switcher) but say `noindex, follow`, stay out of the
 * sitemap and out of every hreflang set.
 */
export const indexedLocales: readonly Locale[] = ["es", "en", "pt"];

export function isIndexedLocale(locale: string): boolean {
  return (indexedLocales as readonly string[]).includes(locale);
}

/** The languages that go in hreflang sets and the sitemap, in routing order. */
export const hreflangLocales: readonly Locale[] = locales.filter(isIndexedLocale);

// Which template pages Google should index (phase 19.2, docs/seo/indexacion.md).
// AdSense rejected the site on 2026-11-07 for "low value content": ~200 pages
// per language were conversion pages built from one template. Only the
// conversions people actually search for stay indexed (and get text of their
// own); the rest keep working for whoever lands on them, with
// `noindex, follow`, a canonical to themselves and out of the sitemap.

/** Conversion pages that stay indexed, by from → to. */
export const indexedConversionPairs: ReadonlyArray<readonly [FormatId, FormatId]> = [
  // Photos from phones and the web
  ["heic", "png"],
  ["heic", "pdf"],
  ["webp", "jpg"],
  ["webp", "png"],
  ["avif", "jpg"],
  // Everyday image formats
  ["png", "jpg"],
  ["bmp", "png"],
  ["tiff", "jpg"],
  ["tiff", "pdf"],
  // Icons and vector
  ["png", "ico"],
  ["svg", "pdf"],
  // Images and PDF
  ["png", "pdf"],
  ["pdf", "jpg"],
  ["pdf", "png"],
  // Office documents
  ["xlsx", "pdf"],
  ["xls", "pdf"],
  ["odt", "pdf"],
  ["rtf", "pdf"],
  ["txt", "pdf"],
  // Phase 20.5b: conversions that brought clicks or impressions while in noindex
  ["csv", "pdf"],
  ["gif", "pdf"],
  ["odp", "pdf"],
  ["webp", "pdf"],
  ["ods", "pdf"],
];

const indexedConversions = new Set(indexedConversionPairs.map(([from, to]) => `${from}>${to}`));

export function isIndexedConversion(conversion: Pick<Conversion, "from" | "to">): boolean {
  return indexedConversions.has(`${conversion.from}>${conversion.to}`);
}

/**
 * Tool pages that are near copies of another indexed one and get almost no
 * searches of their own: same criterion as the conversion pages.
 */
export const noindexTools: ReadonlySet<ToolId> = new Set<ToolId>([
  "json-to-toml",
  "toml-to-json",
  "excel-to-ods",
  // Phase 20.0b (docs/seo/inventario-2026-12.md): secondary URLs of the tools
  // that phase 20 merges into one interface, with no demand in Search Console.
  // Main URLs that stay indexed: organize-pdf and json-to-csv.
  "extract-pdf-pages",
  "delete-pdf-pages",
  "json-to-xml",
  "yaml-to-json",
  "csv-to-json",
  "json-to-yaml",
  "xml-to-json",
]);

export function isIndexedTool(id: ToolId): boolean {
  return !noindexTools.has(id);
}

/** Entries (tools + conversions) a category needs to be indexed (phase 20.0b). */
export const minIndexedCategoryEntries = 5;

/**
 * Small categories that stay indexed because their page had demand
 * (inventario-2026-12). Empty since 20.5b: the owner moved `archive` (two
 * entries, almost the same page as its tools) back to `noindex` on 2026-12-09.
 */
const demandedCategories: ReadonlySet<ToolCategory> = new Set<ToolCategory>();

/**
 * A category page with few tools is almost the same page as the tool itself:
 * indexed from five entries up, or when it had clicks or impressions.
 */
export function isIndexedCategory(category: ToolCategory): boolean {
  if (demandedCategories.has(category)) return true;
  const { tools, conversions } = categoryEntries(category);
  return tools.length + conversions.length >= minIndexedCategoryEntries;
}

/**
 * Long-tail pages out of the index in phase 20.0b (by page id; a page and its
 * translations go together): no clicks or impressions to speak of in es/en/pt.
 */
export const noindexLongtailIds: ReadonlySet<string> = new Set([
  "heic-jpg-iphone-es",
  "heic-jpg-iphone-pt",
  "foto-sat-es",
  "pdf-govbr-pt",
  "pdf-whatsapp-es",
]);

export function isIndexedLongtail(page: { id: string }): boolean {
  return !noindexLongtailIds.has(page.id);
}

/** Next metadata for a page that works but should stay out of the index. */
export const noindexFollow = { index: false, follow: true } as const;
