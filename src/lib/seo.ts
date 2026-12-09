import type { MetadataRoute } from "next";
import { allToolsSlugs, categorySlug, publishedCategories } from "@/config/categories";
import { conversionPages, conversionSlug } from "@/config/conversion-pages";
import { creditsSlugs } from "@/config/credits";
import { hreflangLocales, isIndexedCategory, isIndexedConversion, isIndexedLocale, isIndexedLongtail, isIndexedTool } from "@/config/indexing";
import { availableTools, tools } from "@/config/tools";
import { longtailPages, longtailTranslation } from "@/content/longtail";
import lastmod from "@/config/lastmod.json";
import { guideLocales, guidePath, guides, guidesFor, guidesSlugs } from "@/content/guides/meta";
import { defaultLocale, type Locale } from "@/i18n/routing";
import { proEnabled } from "@/lib/pro";

/**
 * NEXT_PUBLIC_SITE_URL as an origin, or undefined when it is missing, empty or
 * not a URL. A bare host ("example.com") gets https://. A bad value must never
 * throw: `new URL()` on it would turn every page into a 500.
 */
export function configuredSiteUrl(raw = process.env.NEXT_PUBLIC_SITE_URL): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  for (const candidate of value.includes("://") ? [value] : [`https://${value}`]) {
    try {
      const url = new URL(candidate);
      if (url.protocol === "http:" || url.protocol === "https:") return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
    } catch {
      // try the next form
    }
  }
  return undefined;
}

export function siteUrl() {
  return configuredSiteUrl() ?? "http://localhost:3000";
}

/** A page's path in each language, e.g. l => `/${slugs[l]}` ("" for home). */
export type LocalizedPath = (locale: Locale) => string;

/** canonical + hreflang alternates (x-default → the default locale) for Next metadata. */
export function alternatesFor(locale: Locale, path: LocalizedPath) {
  return {
    canonical: `/${locale}${path(locale)}`,
    languages: {
      ...Object.fromEntries(hreflangLocales.map((l) => [l, `/${l}${path(l)}`])),
      "x-default": `/${defaultLocale}${path(defaultLocale)}`,
    },
  };
}

/** Every public, indexable page in every language, with its translations (noindex pages left out, see config/indexing.ts). */
export function sitemapEntries(base = siteUrl()): MetadataRoute.Sitemap {
  const pages: { path: LocalizedPath; priority: number; lastmod?: string }[] = [
    { path: () => "", priority: 1 },
    ...(proEnabled() ? [{ path: () => "/pricing", priority: 0.6 }] : []),
    { path: () => "/privacy", priority: 0.3, lastmod: lastmod.pages.privacy },
    { path: () => "/terms", priority: 0.3, lastmod: lastmod.pages.terms },
    { path: () => "/contact", priority: 0.3, lastmod: lastmod.pages.contact },
    { path: () => "/about", priority: 0.5, lastmod: lastmod.pages.about },
    { path: (l: Locale) => `/${creditsSlugs[l]}`, priority: 0.2, lastmod: lastmod.pages.credits },
    { path: (l: Locale) => `/${allToolsSlugs[l]}`, priority: 0.8 },
    ...publishedCategories.filter(isIndexedCategory).map((c) => ({ path: (l: Locale) => `/${categorySlug(c, l)}`, priority: 0.8 })),
    ...availableTools.filter(isIndexedTool).map((id) => ({ path: (l: Locale) => `/${tools[id].slugs[l]}`, priority: 0.9, lastmod: (lastmod.tools as Record<string, string>)[id] })),
    ...conversionPages.filter(isIndexedConversion).map((c) => ({ path: (l: Locale) => `/${conversionSlug(c, l)}`, priority: 0.8 })),
  ];
  const localized = pages.flatMap(({ path, priority, lastmod: modified }) =>
    hreflangLocales.map((locale) => ({
      url: `${base}/${locale}${path(locale)}`,
      ...(modified ? { lastModified: modified } : {}),
      changeFrequency: "monthly" as const,
      priority,
      alternates: { languages: Object.fromEntries(hreflangLocales.map((l) => [l, `${base}/${l}${path(l)}`])) },
    })),
  );
  // Long-tail pages exist only in the languages they were written in.
  const longtail = longtailPages.filter((page) => isIndexedLocale(page.locale) && isIndexedLongtail(page)).map((page) => {
    const versions = hreflangLocales.flatMap((l) => {
      const t = longtailTranslation(page, l);
      return t && isIndexedLongtail(t) ? [[l, `${base}/${l}/${t.slug}`] as const] : [];
    });
    return {
      url: `${base}/${page.locale}/${page.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      alternates: { languages: Object.fromEntries(versions) },
    };
  });
  // Guides and their index exist only in the languages they are written in.
  const indexedGuideLocales = guideLocales.filter(isIndexedLocale);
  const indexes = indexedGuideLocales.map((locale) => ({
    url: `${base}/${locale}/${guidesSlugs[locale]}`,
    // The index changes when a guide is added or updated.
    lastModified: guidesFor(locale)[0].updated,
    changeFrequency: "weekly" as const,
    priority: 0.6,
    alternates: { languages: Object.fromEntries(indexedGuideLocales.map((l) => [l, `${base}/${l}/${guidesSlugs[l]}`])) },
  }));
  const articles = guides.flatMap((guide) => {
    const versions = hreflangLocales.flatMap((l) => {
      const path = guidePath(guide, l);
      return path ? [[l, `${base}/${l}${path}`] as const] : [];
    });
    return versions.map(([, url]) => ({
      url,
      lastModified: guide.updated,
      changeFrequency: "monthly" as const,
      priority: 0.7,
      alternates: { languages: Object.fromEntries(versions) },
    }));
  });
  return [...localized, ...longtail, ...indexes, ...articles];
}

/** SoftwareApplication structured data (schema.org) for a free web tool page. */
export function softwareApplicationJsonLd({
  name,
  description,
  url,
  locale,
}: {
  name: string;
  description: string;
  url: string;
  locale: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name,
    description,
    url,
    inLanguage: locale,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web browser",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
}
