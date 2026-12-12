// Utilities family: QR codes, text diff, text statistics, passwords, colors.
import { ConversionError } from "@/lib/convert-error";
import { qrMatrix, qrSvg } from "@/lib/qr/qr";
import { applyPatch } from "diff";
import { diffLines, diffStats, unifiedPatch } from "@/lib/text/diff";
import { textStats } from "@/lib/text/count";
import { generatePasswords } from "@/lib/text/password";
import { textFixture } from "../fixtures";
import type { Case, EvalFixture } from "../lib";

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const lines = (n: number, tweak: number) => Array.from({ length: n }, (_, i) => (i % tweak === 0 ? `línea cambiada ${i}` : `línea ${i} del texto de prueba`)).join("\n");

export async function utilityFixtures(): Promise<EvalFixture[]> {
  return [
    textFixture("common", "short.txt", "texto corto de una frase", "Hola, mundo. Esta es una prueba.\nSegunda línea."),
    textFixture("large", "large-20k-lines.txt", "20.000 líneas (~700 KB)", lines(20_000, 1_000_000)),
    textFixture("large", "large-qr-2900.txt", "2.900 caracteres (cerca del máximo de un QR)", "x".repeat(2900)),
    textFixture("rare", "rare-unicode.txt", "emoji, chino, árabe y combinaciones", "🦜🇦🇷 你好世界 مرحبا é ñ​‮\n"),
    textFixture("broken", "too-long-qr.txt", "9.000 caracteres: no entran en un QR", "y".repeat(9000)),
    textFixture("broken", "empty.txt", "texto vacío", ""),
  ];
}

export const utilityCases: Case[] = [
  {
    tool: "qr-generator",
    applies: (f) => f.name !== "large-20k-lines.txt",
    async run(f) {
      const text = dec(f.bytes);
      if (!text) throw new ConversionError("invalidData");
      const m = qrMatrix(text, "M");
      const svg = qrSvg(m, { dark: "#000", light: "#fff" });
      return {
        output: enc(svg),
        async validate() {
          const dark = m.modules.reduce((n, v) => n + v, 0);
          return { valid: svg.startsWith("<svg") && dark > 0, detail: `matriz ${m.size}×${m.size}, ${dark} módulos oscuros` };
        },
      };
    },
  },
  {
    tool: "text-diff",
    applies: (f) => f.name === "large-20k-lines.txt" || f.name === "short.txt",
    async run(f) {
      const a = dec(f.bytes);
      const b = f.name === "short.txt" ? a.replace("mundo", "Argentina") : lines(20_000, 500);
      const result = diffLines(a, b, { mode: "line", locale: "es" });
      const stats = diffStats(result);
      const patch = unifiedPatch(a, b);
      return {
        output: enc(patch),
        validate: async () => {
          const detail = `+${stats.added} −${stats.removed} ~${stats.changed} líneas`;
          if (f.name === "short.txt") {
            // Known case: one line changed in place, so the counts and the patch are fixed.
            const expected = [
              "===================================================================",
              "--- original.txt",
              "+++ new.txt",
              "@@ -1,2 +1,2 @@",
              "-Hola, mundo. Esta es una prueba.",
              "+Hola, Argentina. Esta es una prueba.",
              " Segunda línea.",
              "\\ No newline at end of file",
              "",
            ].join("\n");
            const known = patch === expected && stats.changed === 1 && stats.added === 0 && stats.removed === 0;
            return { valid: known, detail: `${detail}; ${known ? "el parche coincide con el esperado" : "el parche NO coincide con el esperado"}` };
          }
          // Large case: the patch must rebuild the new text from the old one.
          const rebuilt = applyPatch(a, patch);
          return { valid: patch.includes("@@") && rebuilt === b, detail: `${detail}; ${rebuilt === b ? "aplicar el parche al original da el texto nuevo" : "el parche no reconstruye el texto nuevo"}` };
        },
      };
    },
  },
  {
    tool: "text-counter",
    async run(f) {
      const text = dec(f.bytes);
      const s = textStats(text, "es");
      return { output: enc(JSON.stringify(s)), validate: async () => ({ valid: s.characters === [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(text)].length, detail: `${s.characters} caracteres, ${s.words} palabras, ${s.lines} líneas` }) };
    },
  },
  {
    tool: "password-generator",
    applies: (f) => f.name === "short.txt",
    async run() {
      const out = generatePasswords({ length: 24, lowercase: true, uppercase: true, digits: true, symbols: true, avoidAmbiguous: false } as never, undefined);
      return { output: enc(out.join("\n")), validate: async () => ({ valid: out.every((p) => p.length === 24) && new Set(out).size === out.length, detail: `${out.length} claves de 24 caracteres` }) };
    },
  },
];

export const utilityGroups = [{ cases: utilityCases, fixtures: utilityFixtures }];
