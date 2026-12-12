// Phase 21.6a: where Markdown → HTML spends its time and memory with large.md,
// and how other parsers compare. Each variant runs in its own process so the
// peak RSS (process.resourceUsage().maxRSS) belongs to that variant alone.
//
// Candidates are NOT project dependencies; install them apart:
//   mkdir -p /tmp/eval-alt && cd /tmp/eval-alt && npm init -y && \
//     npm install markdown-it@15.0.3 micromark@4.0.3 micromark-extension-gfm@3.0.0
// Run (from the repo root):
//   ALT_DIR=/tmp/eval-alt npx vite-node --config vitest.config.ts scripts/eval/alt/markdown.ts
//   (add --browser to also time marked + DOMPurify in Chromium; needs CHROME_PATH or /usr/bin/google-chrome)
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { ROOT } from "../fixtures";
import { writeAlt } from "./common";

const ALT_DIR = process.env.ALT_DIR ?? "/tmp/eval-alt";
const SELF = join(ROOT, "scripts", "eval", "alt", "markdown.ts");

/** Same generator as `markdownFixtures` in families/datos.ts (20.000 sections, ~2,8 MB). */
export const largeMd = () =>
  Array.from({ length: 20_000 }, (_, i) => `## Sección ${i}\n\nTexto con **negrita**, *cursiva* y un [enlace](https://example.com/${i}).\n\n- uno\n- dos\n\n| a | b |\n|---|---|\n| ${i} | x |\n`).join("\n");

function installDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, DOMParser: dom.window.DOMParser, Node: dom.window.Node, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement });
}

type Variant = () => Promise<string>;
const altRequire = () => createRequire(join(ALT_DIR, "package.json"));

const variants: Record<string, (md: string) => Variant> = {
  // The site's pipeline, whole (jsdom stands in for the page, as in the bench).
  "site-full": (md) => async () => {
    installDom();
    const { markdownToHtml } = await import("@/lib/markup/markdown");
    return markdownToHtml(md, { fullDocument: true });
  },
  // Stages of the same pipeline.
  "marked-only": (md) => async () => {
    const { marked } = await import("marked");
    return marked.parse(md, { gfm: true, async: false }) as string;
  },
  "dompurify-only": (md) => async () => {
    const { marked } = await import("marked");
    const html = marked.parse(md, { gfm: true, async: false }) as string;
    installDom();
    const { sanitizeHtml } = await import("@/lib/markup/markdown");
    const t = performance.now();
    const out = sanitizeHtml(html);
    stageMs = performance.now() - t;
    return out;
  },
  "title-domparser-only": (md) => async () => {
    const { marked } = await import("marked");
    const html = marked.parse(md, { gfm: true, async: false }) as string;
    installDom();
    const t = performance.now();
    const title = new DOMParser().parseFromString(html, "text/html").querySelector("h1")?.textContent ?? "";
    stageMs = performance.now() - t;
    return title;
  },
  // Alternatives: parsers that are safe without a sanitizer when raw HTML is off.
  "markdown-it-nohtml": (md) => async () => {
    const MarkdownIt = altRequire()("markdown-it");
    return new MarkdownIt({ html: false, linkify: false }).render(md) as string;
  },
  "micromark-gfm-nohtml": (md) => async () => {
    const req = altRequire();
    const { micromark } = await import(req.resolve("micromark"));
    const { gfm, gfmHtml } = await import(req.resolve("micromark-extension-gfm"));
    return micromark(md, { extensions: [gfm()], htmlExtensions: [gfmHtml()] }) as string;
  },
};

let stageMs: number | undefined;

async function runOne(name: string) {
  const md = largeMd();
  const base = process.resourceUsage().maxRSS;
  const t = performance.now();
  const out = await variants[name]!(md)();
  const ms = performance.now() - t;
  const peakMb = (process.resourceUsage().maxRSS - base) / 1024;
  console.log(JSON.stringify({ variant: name, inputBytes: Buffer.byteLength(md), ms: Math.round(ms), stageMs: stageMs && Math.round(stageMs), peakExtraMb: Math.round(peakMb), outputBytes: Buffer.byteLength(out) }));
}

async function browser(md: string) {
  const { chromium } = await import("playwright-core");
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--enable-precise-memory-info", "--js-flags=--expose-gc"] });
  const rows = [];
  // "escaped": the alternative without DOMPurify — marked's raw-HTML tokens are escaped and only
  // http(s)/mailto/relative links are kept, so nothing executable can come out of the parser.
  for (const mode of ["dompurify", "tokens", "escaped"] as const) {
    const page = await b.newPage();
    await page.setContent("<!doctype html><html><body></body></html>");
    await page.addScriptTag({ content: readFileSync(join(ROOT, "node_modules/marked/lib/marked.umd.js"), "utf8") });
    await page.addScriptTag({ content: readFileSync(join(ROOT, "node_modules/dompurify/dist/purify.min.js"), "utf8") });
    const result = await page.evaluate(
      ([text, mode]) => {
        type M = { parse(s: string, o: object): string; use(o: object): void; lexer(s: string): { type: string; depth?: number; text?: string }[] };
        const w = window as unknown as { marked: M & { Marked: new () => M }; DOMPurify: { sanitize(s: string, o: object): string }; gc(): void; performance: { memory: { usedJSHeapSize: number } } };
        const heap = () => Math.round(w.performance.memory.usedJSHeapSize / 1e6);
        w.gc();
        const h0 = heap();
        const t0 = performance.now();
        let clean: string;
        let title = "";
        if (mode === "dompurify" || mode === "tokens") {
          // "tokens" is the site's pipeline since 22.4: lexed once, title from the heading token (no DOMParser over the whole page).
          const tokens = mode === "tokens" ? (w.marked.lexer(text) as { type: string; depth?: number; text?: string }[]) : [];
          const html = mode === "tokens" ? (w.marked as unknown as { parser(t: unknown, o: object): string }).parser(tokens, { gfm: true }) : w.marked.parse(text, { gfm: true, async: false });
          const t1 = performance.now();
          const h1 = heap();
          clean = w.DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ["style", "form", "button", "textarea", "select"] });
          const t2 = performance.now();
          const h2 = heap();
          title = mode === "tokens" ? (tokens.find((t) => t.type === "heading" && t.depth === 1)?.text ?? "") : (new DOMParser().parseFromString(clean, "text/html").querySelector("h1")?.textContent ?? "");
          const t3 = performance.now();
          return { mode, markedMs: Math.round(t1 - t0), sanitizeMs: Math.round(t2 - t1), titleMs: Math.round(t3 - t2), totalMs: Math.round(t3 - t0), heapStartMb: h0, heapAfterMarkedMb: h1, heapAfterSanitizeMb: h2, heapEndMb: heap(), outputBytes: clean.length, title };
        }
        const safe = new w.marked.Marked();
        const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
        const okUrl = (href: string) => /^(https?:|mailto:|#|\/|\.|[^:]*$)/i.test(href.trim());
        safe.use({
          renderer: {
            html: ({ text }: { text: string }) => esc(text),
            link({ href, text }: { href: string; text: string }) { return okUrl(href) ? false : esc(text); },
            image({ href, text }: { href: string; text: string }) { return okUrl(href) ? false : esc(text); },
          },
        });
        clean = safe.parse(text, { gfm: true, async: false });
        const t1 = performance.now();
        const h1 = heap();
        // Title from the token stream instead of re-parsing the whole HTML.
        title = safe.lexer(text).find((t) => t.type === "heading" && t.depth === 1)?.text ?? "";
        const t2 = performance.now();
        return { mode, markedMs: Math.round(t1 - t0), sanitizeMs: 0, titleMs: Math.round(t2 - t1), totalMs: Math.round(t2 - t0), heapStartMb: h0, heapAfterMarkedMb: h1, heapEndMb: heap(), outputBytes: clean.length, title };
      },
      [md, mode] as const,
    );
    rows.push({ variant: `chromium ${mode}`, ...result });
    await page.close();
  }
  await b.close();
  return rows;
}

const arg = process.argv.slice(2).find((a) => !a.startsWith("-") && a in variants);
const OUT = join(ROOT, "docs", "eval", "resultados", "alternativas-markdown.json");
if (arg) {
  await runOne(arg);
} else {
  // --only-browser keeps the Node rows of a previous run (micromark alone takes minutes).
  const onlyBrowser = process.argv.includes("--only-browser");
  const rows: { variant: string }[] = onlyBrowser && existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")).rows as { variant: string }[]).filter((r) => !r.variant.startsWith("chromium")) : [];
  for (const name of onlyBrowser ? [] : Object.keys(variants)) {
    const r = spawnSync("npx", ["vite-node", "--config", "vitest.config.ts", SELF, name], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ALT_DIR }, maxBuffer: 1 << 26 });
    const line = r.stdout.trim().split("\n").find((l) => l.startsWith("{"));
    const row = line ? JSON.parse(line) : { variant: name, error: (r.stderr || r.stdout).slice(-300) };
    console.log(row);
    rows.push(row);
  }
  if (process.argv.includes("--browser") || onlyBrowser) {
    for (const row of await browser(largeMd())) {
      console.log(row);
      rows.push(row);
    }
  }
  writeAlt("markdown", { fixture: "large.md (generado, igual que families/datos.ts)", note: "Node: peakExtraMb = maxRSS del proceso menos el de antes de la variante, stageMs = solo la etapa aislada (jsdom hace de navegador). Chromium: heap JS usado tras cada etapa (performance.memory, sin GC entre etapas).", rows });
}
