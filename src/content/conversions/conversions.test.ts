import { describe, expect, it } from "vitest";
import { conversions } from "@/config/formats";
import { indexedConversionPairs } from "@/config/indexing";
import { limits } from "@/config/limits";
import { locales } from "@/i18n/routing";
import {
  conversionContentByLocale,
  conversionKey,
  type ConversionContent,
} from ".";

// Phase 19.2b: every indexed conversion page must carry text of its own, not
// only the template: the 24 of docs/seo/indexacion.md (19 from phase 20.0b plus 5 from 20.5b), in every
// language. The text of the pages that left the index stays for the day they
// come back (five did in phase 20.5b).
const required = indexedConversionPairs;
const conversionKeys = new Set(conversions.map(conversionKey));

const allText = (c: ConversionContent) => [
  ...c.when,
  ...c.differences,
  ...c.kept,
  ...c.lost,
  ...c.limits,
  ...c.steps,
  ...c.faq.flatMap(({ q, a }) => [q, a]),
];

const words = (c: ConversionContent) =>
  allText(c).join(" ").split(/\s+/).filter(Boolean).length;
const cjkChars = (c: ConversionContent) =>
  (
    allText(c)
      .join("")
      .match(/[一-鿿]/g) ?? []
  ).length;

describe("conversion page content", () => {
  it("covers every indexed conversion (24)", () => {
    expect(required).toHaveLength(24);
  });

  for (const [from, to] of required) {
    const key = conversionKey({ from, to });
    describe(key, () => {
      for (const locale of locales) {
        it(`has complete text in ${locale}`, () => {
          const c = conversionContentByLocale[locale][key];
          expect(c, `${locale} ${key}`).toBeDefined();
          if (!c) return;
          expect(c.when.length).toBeGreaterThan(0);
          expect(c.differences.length).toBeGreaterThan(0);
          expect(c.kept.length).toBeGreaterThan(1);
          expect(c.lost.length).toBeGreaterThan(0);
          expect(c.limits.length).toBeGreaterThan(0);
          expect(c.steps.length).toBeGreaterThanOrEqual(3);
          expect(c.steps.length).toBeLessThanOrEqual(4);
          expect(c.faq.length).toBeGreaterThanOrEqual(3);
          for (const s of allText(c))
            expect(s.trim().length, s).toBeGreaterThan(locale === "zh" ? 2 : 5);
          // Enough to be a page of its own, not a template with two lines.
          if (locale === "zh") expect(cjkChars(c)).toBeGreaterThan(240);
          else expect(words(c)).toBeGreaterThan(160);
        });
      }

      it("has the same shape in every language as in Spanish", () => {
        const es = conversionContentByLocale.es[key]!;
        for (const locale of locales) {
          const c = conversionContentByLocale[locale][key]!;
          for (const field of [
            "when",
            "differences",
            "kept",
            "lost",
            "limits",
            "steps",
            "faq",
          ] as const) {
            expect(c[field].length, `${locale} ${key} ${field}`).toBe(
              es[field].length,
            );
          }
        }
      });
    });
  }

  it("only real conversions get text", () => {
    for (const locale of locales) {
      for (const key of Object.keys(conversionContentByLocale[locale]))
        expect(conversionKeys.has(key as never), key).toBe(true);
    }
  });

  it("does not repeat paragraphs between conversions", () => {
    for (const locale of locales) {
      const seen = new Map<string, string>();
      for (const [key, c] of Object.entries(
        conversionContentByLocale[locale],
      )) {
        for (const p of [...c!.when, ...c!.differences]) {
          expect(
            seen.get(p),
            `${locale}: "${p}" in ${key} and ${seen.get(p)}`,
          ).toBeUndefined();
          seen.set(p, key);
        }
      }
    }
  });

  it("zh text has no Spanish, Portuguese or French words left over", () => {
    const leftovers =
      /\b(el|la|los|las|de|que|para|une|des|não|você|archivo|fichier|arquivo)\b/i;
    for (const c of Object.values(conversionContentByLocale.zh)) {
      for (const s of allText(c!)) expect(s, s).not.toMatch(leftovers);
    }
  });

  it("quotes the real size limit of the free plan", () => {
    const mb = limits.free.serverMaxFileBytes / (1024 * 1024);
    for (const locale of locales) {
      for (const [key, c] of Object.entries(
        conversionContentByLocale[locale],
      )) {
        // Browser conversions have no plan limit (their MB figures are other facts).
        if (
          conversions.find((v) => conversionKey(v) === key)?.engine !== "server"
        )
          continue;
        for (const s of c!.limits) {
          for (const m of s.matchAll(/(\d+)\s?(?:MB|Mo)/g))
            expect(Number(m[1]), `${locale} ${key}`).toBe(mb);
        }
      }
    }
  });
});
