import { afterEach, describe, expect, it, vi } from "vitest";
import { alternatesFor, configuredSiteUrl, sitemapEntries, softwareApplicationJsonLd } from "./seo";

describe("alternatesFor", () => {
  it("lists every language plus x-default", () => {
    const alt = alternatesFor("pt", (l) => (l === "es" ? "/unir-pdf" : "/merge-pdf"));
    expect(alt.canonical).toBe("/pt/merge-pdf");
    expect(alt.languages).toMatchObject({ es: "/es/unir-pdf", en: "/en/merge-pdf", "x-default": "/es/unir-pdf" });
  });
});

describe("sitemapEntries", () => {
  const entries = sitemapEntries("https://fileflip.app");

  it("only has real, past lastmod dates, never a made-up one (phase 20.0c)", () => {
    const today = new Date().toISOString().slice(0, 10);
    const dated = entries.filter((e) => e.lastModified);
    expect(dated.length).toBeGreaterThan(300);
    for (const e of dated) {
      const date = String(e.lastModified);
      expect(date, e.url).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(date <= today, e.url).toBe(true);
    }
    // A tool page gets the date its component last changed in git; pages with no source of their own get none.
    expect(entries.find((e) => e.url === "https://fileflip.app/es/unir-pdf")?.lastModified).toBeTruthy();
    expect(entries.find((e) => e.url === "https://fileflip.app/es")?.lastModified).toBeUndefined();
  });

  it("includes home, tools and conversion pages in every indexed language", () => {
    const urls = entries.map((e) => e.url);
    expect(urls).toContain("https://fileflip.app/es");
    expect(urls).toContain("https://fileflip.app/pt");
    expect(urls).toContain("https://fileflip.app/es/unir-pdf");
    expect(urls).toContain("https://fileflip.app/en/heic-to-pdf");
    expect(urls).toContain("https://fileflip.app/es/creditos");
    expect(urls).toContain("https://fileflip.app/en/credits");
    // French and Chinese are out of the index (phase 20.5a).
    expect(urls).not.toContain("https://fileflip.app/zh");
    expect(urls).not.toContain("https://fileflip.app/fr/heic-en-pdf");
    // Phase 20.0b: conversions without demand are out of the sitemap.
    expect(urls).not.toContain("https://fileflip.app/en/jpg-to-png");
    expect(urls).not.toContain("https://fileflip.app/es/extraer-paginas-pdf");
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("links each URL to its translations", () => {
    const entry = entries.find((e) => e.url === "https://fileflip.app/en/webp-to-jpg");
    expect(entry?.alternates?.languages).toMatchObject({
      es: "https://fileflip.app/es/webp-a-jpg",
      pt: "https://fileflip.app/pt/webp-para-jpg",
    });
  });

  it("includes long-tail pages only in their own language", () => {
    const urls = entries.map((e) => e.url);
    expect(urls).toContain("https://fileflip.app/es/comprimir-pdf-para-afip");
    expect(urls).not.toContain("https://fileflip.app/en/comprimir-pdf-para-afip");
    // Phase 20.0b: long-tail pages without demand are out of the sitemap.
    expect(urls).not.toContain("https://fileflip.app/es/heic-a-jpg-desde-iphone");
    expect(urls).not.toContain("https://fileflip.app/es/reducir-pdf-para-whatsapp");
  });

  it("leaves out private pages", () => {
    expect(entries.some((e) => /\/(account|login)/.test(e.url))).toBe(false);
  });

  describe("pricing page", () => {
    afterEach(() => vi.unstubAllEnvs());
    const hasPricing = () => sitemapEntries("https://fileflip.app").some((e) => e.url.endsWith("/pricing"));

    it("is left out while Pro is off", () => {
      vi.stubEnv("PRO_ENABLED", "");
      expect(hasPricing()).toBe(false);
    });

    it("is listed with PRO_ENABLED=true", () => {
      vi.stubEnv("PRO_ENABLED", "true");
      expect(hasPricing()).toBe(true);
    });
  });
});

describe("softwareApplicationJsonLd", () => {
  it("describes a free web tool", () => {
    const data = softwareApplicationJsonLd({
      name: "Unir PDF",
      description: "Combina PDF",
      url: "https://example.com/es/unir-pdf",
      locale: "es",
    });
    expect(data).toMatchObject({
      "@type": "SoftwareApplication",
      name: "Unir PDF",
      url: "https://example.com/es/unir-pdf",
      inLanguage: "es",
      isAccessibleForFree: true,
      offers: { price: "0" },
    });
  });
});

describe("configuredSiteUrl", () => {
  it("normalizes a valid origin", () => {
    expect(configuredSiteUrl("https://fileflect.app/")).toBe("https://fileflect.app");
    expect(configuredSiteUrl(" http://localhost:3000 ")).toBe("http://localhost:3000");
  });

  it("adds https:// to a bare host", () => {
    expect(configuredSiteUrl("app-production.up.railway.app")).toBe("https://app-production.up.railway.app");
  });

  it("ignores missing, empty or invalid values instead of throwing (every page would be a 500)", () => {
    for (const raw of [undefined, "", "   ", "http://", "ftp://example.com", "not a url"]) {
      expect(configuredSiteUrl(raw)).toBeUndefined();
    }
  });
});
