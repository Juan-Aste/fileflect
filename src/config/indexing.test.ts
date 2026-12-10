import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/routing";
import { sitemapEntries } from "@/lib/seo";
import { conversionPages, conversionSlug } from "./conversion-pages";
import { categorySlug, publishedCategories } from "./categories";
import { indexedConversionPairs, indexedLocales, isIndexedCategory, isIndexedConversion, isIndexedLocale, isIndexedLongtail, isIndexedTool, noindexLongtailIds, noindexTools } from "./indexing";
import { longtailPages } from "@/content/longtail";
import { availableTools, tools } from "./tools";

describe("indexing", () => {
  it("indexes 15 to 60 existing conversions, each once", () => {
    expect(indexedConversionPairs.length).toBeGreaterThanOrEqual(15);
    expect(indexedConversionPairs.length).toBeLessThanOrEqual(60);
    const keys = indexedConversionPairs.map(([from, to]) => `${from}>${to}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const [from, to] of indexedConversionPairs) {
      expect(conversionPages.some((c) => c.from === from && c.to === to), `${from}>${to}`).toBe(true);
    }
  });

  it("keeps the big categories indexed and the one- or two-tool ones out", () => {
    for (const c of ["image", "pdf", "document", "data", "audio", "video"] as const) expect(isIndexedCategory(c), c).toBe(true);
    for (const c of ["font", "cad", "3d", "ebook"] as const) expect(isIndexedCategory(c), c).toBe(false);
  });

  it("phase 20.5b: the archive category (two entries) goes back to noindex, no exceptions left", () => {
    expect(isIndexedCategory("archive")).toBe(false);
  });

  it("phase 20.0b: secondary URLs of the merged tools leave the index, the main ones and ods-to-excel stay", () => {
    for (const id of ["extract-pdf-pages", "delete-pdf-pages", "json-to-xml", "yaml-to-json", "csv-to-json", "json-to-yaml", "xml-to-json"] as const) {
      expect(isIndexedTool(id), id).toBe(false);
    }
    for (const id of ["organize-pdf", "rotate-pdf", "json-to-csv", "ods-to-excel", "spreadsheet-converter"] as const) {
      expect(isIndexedTool(id), id).toBe(true);
    }
  });

  it("phase 20.5b: the five conversions that had clicks come back to the index", () => {
    for (const [from, to] of [["csv", "pdf"], ["gif", "pdf"], ["odp", "pdf"], ["webp", "pdf"], ["ods", "pdf"]] as const) {
      expect(isIndexedConversion({ from, to }), `${from}>${to}`).toBe(true);
    }
    // Still noindex: little demand, revisited with new data in about three months.
    for (const [from, to] of [["jpg", "bmp"], ["jpg", "tiff"], ["tiff", "png"], ["heic", "webp"], ["ico", "pdf"]] as const) {
      expect(isIndexedConversion({ from, to }), `${from}>${to}`).toBe(false);
    }
  });

  it("phase 20.0b: the conversions without demand stay out of the index, the ones with demand stay in (24 now)", () => {
    expect(indexedConversionPairs).toHaveLength(24);
    for (const [from, to] of [["jpg", "png"], ["jpg", "pdf"], ["heic", "jpg"], ["docx", "pdf"], ["pdf", "docx"], ["svg", "png"]] as const) {
      expect(isIndexedConversion({ from, to }), `${from}>${to}`).toBe(false);
    }
    for (const [from, to] of [["heic", "pdf"], ["webp", "jpg"], ["pdf", "jpg"], ["xlsx", "pdf"], ["txt", "pdf"]] as const) {
      expect(isIndexedConversion({ from, to }), `${from}>${to}`).toBe(true);
    }
  });

  it("long tail: the pages without demand are out of the index and the sitemap, the others stay", () => {
    const urls = new Set(sitemapEntries("https://x").map((e) => e.url));
    for (const id of noindexLongtailIds) expect(longtailPages.some((p) => p.id === id), id).toBe(true);
    for (const page of longtailPages) {
      const url = `https://x/${page.locale}/${page.slug}`;
      expect(urls.has(url), url).toBe(isIndexedLocale(page.locale) && isIndexedLongtail(page));
    }
    expect(longtailPages.some((p) => isIndexedLocale(p.locale) && isIndexedLongtail(p))).toBe(true);
  });

  it("only noindexes published tools", () => {
    for (const id of noindexTools) expect(availableTools).toContain(id);
  });

  it("the sitemap lists indexable pages only, and every indexable one", () => {
    const urls = new Set(sitemapEntries("https://x").map((e) => e.url));
    for (const locale of locales) {
      for (const c of conversionPages) {
        expect(urls.has(`https://x/${locale}/${conversionSlug(c, locale)}`), conversionSlug(c, locale)).toBe(isIndexedLocale(locale) && isIndexedConversion(c));
      }
      for (const c of publishedCategories) {
        expect(urls.has(`https://x/${locale}/${categorySlug(c, locale)}`), c).toBe(isIndexedLocale(locale) && isIndexedCategory(c));
      }
      for (const id of availableTools) {
        expect(urls.has(`https://x/${locale}/${tools[id].slugs[locale]}`), id).toBe(isIndexedLocale(locale) && isIndexedTool(id));
      }
    }
  });

  it("keeps French and Chinese out of the sitemap and of every hreflang set", () => {
    expect(indexedLocales).toEqual(["es", "en", "pt"]);
    for (const entry of sitemapEntries("https://x")) {
      expect(entry.url, entry.url).toMatch(/^https:\/\/x\/(es|en|pt)(\/|$)/);
      for (const lang of Object.keys(entry.alternates?.languages ?? {})) expect(isIndexedLocale(lang), `${entry.url} ${lang}`).toBe(true);
    }
  });
});
