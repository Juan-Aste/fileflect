// Browser bench (phase 21.2c): drives the compiled site with Playwright, the way a person would
// (pick a file, press the button, wait for the download link), and measures the same things as the
// Node bench (time, output size, validity, memory) for the tools that only run in the browser
// (WASM codecs, Web Workers, canvas).
//
// Usage: see scripts/eval/run-browser.ts. The site must be built (`npm run build`); the runner starts
// `next start` itself unless BASE_URL is set. CHROME_PATH picks the browser (default: Playwright's own).
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { ROOT } from "./fixtures";
import type { EvalFixture, EvalResult, Validation } from "./lib";

export interface Output {
  name: string;
  bytes: Uint8Array;
}

/** What the page did after the button was pressed. */
export type Driven = { outputs: Output[] } | { error: string };

export interface BrowserCase {
  tool: string;
  /** Path of the page, e.g. "/es/comprimir-imagen". */
  path: string;
  applies?(fixture: EvalFixture): boolean;
  /** Picks the file, sets options, presses the button and waits for the result (use `collect`). */
  drive(page: Page, fixture: EvalFixture): Promise<Driven>;
  validate(fixture: EvalFixture, outputs: Output[]): Promise<Validation>;
}

/** Sum of the resident memory of every Chromium process, in MB (0 when `ps` is not available). */
function browserRssMb(): number {
  try {
    const out = execFileSync("ps", ["-eo", "rss=,comm="], { encoding: "utf8" });
    let kb = 0;
    for (const line of out.split("\n")) {
      const m = /^\s*(\d+)\s+(chrom|chrome|headless_shell)/i.exec(line);
      if (m) kb += Number(m[1]);
    }
    return Math.round((kb / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}

/** Puts the fixtures in the page's file input. */
export async function pick(page: Page, fixtures: EvalFixture[]) {
  // Playwright refuses in-memory buffers over 50 MB: then all the files go through temp files with their own names.
  const input = page.locator('input[type="file"]').first();
  if (fixtures.some((f) => f.bytes.length > 40 * 1024 * 1024)) {
    const dir = mkdtempSync(join(tmpdir(), "eval-"));
    const paths = fixtures.map((f) => {
      const path = join(dir, f.name);
      writeFileSync(path, f.bytes);
      return path;
    });
    await input.setInputFiles(paths);
    return;
  }
  await input.setInputFiles(fixtures.map((f) => ({ name: f.name, mimeType: "application/octet-stream", buffer: Buffer.from(f.bytes) })));
}

/** Reads the bytes behind a download link (blob URL) without depending on the download event. */
async function readLink(page: Page, index: number): Promise<Output> {
  const link = page.locator("main a[download]").nth(index);
  const name = (await link.getAttribute("download")) ?? `file-${index}`;
  const base64 = await link.evaluate(async (a: HTMLAnchorElement) => {
    const bytes = new Uint8Array(await (await fetch(a.href)).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  });
  return { name, bytes: new Uint8Array(Buffer.from(base64, "base64")) };
}

/**
 * Waits until the page shows download links (`expectLinks`, default 1) or an alert, and returns them.
 * Alerts outside <main> (the Next.js route announcer) are ignored.
 */
export async function collect(page: Page, timeout: number, expectLinks = 1): Promise<Driven> {
  const links = page.locator("main a[download]");
  const alert = page.locator("main [role=alert]:not(:empty)");
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if ((await links.count()) >= expectLinks) {
      // Let the list settle (the engines add the links one by one).
      await page.waitForTimeout(300);
      const n = await links.count();
      const outputs: Output[] = [];
      for (let i = 0; i < n; i++) outputs.push(await readLink(page, i));
      return { outputs };
    }
    if (await alert.count()) {
      const text = (await alert.first().innerText()).trim();
      if (text) return { error: text };
    }
    await page.waitForTimeout(150);
  }
  return { error: `__timeout__ sin resultado ni mensaje en ${Math.round(timeout / 1000)} s` };
}

export async function runBrowserCase(browser: Browser, baseURL: string, c: BrowserCase, fixture: EvalFixture): Promise<EvalResult> {
  const base = { tool: c.tool, fixture: fixture.name, kind: fixture.kind, inputBytes: fixture.bytes.length };
  const context = await browser.newContext({ locale: "es-ES", viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 120)));
  try {
    await page.goto(new URL(c.path, baseURL).toString(), { waitUntil: "networkidle" });
    const rssBefore = browserRssMb();
    let peak = rssBefore;
    const timer = setInterval(() => (peak = Math.max(peak, browserRssMb())), 250);
    const start = performance.now();
    let driven: Driven;
    try {
      driven = await c.drive(page, fixture);
    } finally {
      clearInterval(timer);
    }
    const ms = Math.round(performance.now() - start);
    const rssDeltaMb = Math.max(0, Math.round((peak - rssBefore) * 10) / 10);
    const crashNote = pageErrors.length ? ` [errores de la página: ${pageErrors.join(" | ")}]` : "";
    if ("error" in driven) {
      const timedOut = driven.error.startsWith("__timeout__");
      return {
        ...base,
        outcome: "error",
        error: `${timedOut ? "Sin respuesta" : "Mensaje en pantalla"}: ${driven.error.replace("__timeout__ ", "")}${crashNote}`.slice(0, 260),
        // The page showed a message the user can read: that is a clean failure; a timeout or a crash is not.
        cleanError: !timedOut && pageErrors.length === 0,
        ms,
        rssDeltaMb,
      };
    }
    let validation: Validation;
    try {
      validation = await c.validate(fixture, driven.outputs);
    } catch (error) {
      validation = { valid: false, detail: `validator failed: ${String(error).slice(0, 150)}` };
    }
    if (pageErrors.length) validation = { ...validation, detail: `${validation.detail}${crashNote}` };
    return {
      ...base,
      outcome: "ok",
      ms,
      outputBytes: driven.outputs.reduce((n, o) => n + o.bytes.length, 0),
      rssDeltaMb,
      validation,
    };
  } catch (error) {
    return { ...base, outcome: "error", error: `Error del banco: ${String(error).slice(0, 200)}`, cleanError: false, ms: 0, rssDeltaMb: 0 };
  } finally {
    await context.close();
  }
}

export async function launchBrowser(): Promise<Browser> {
  const executablePath = process.env.CHROME_PATH ?? (existsSync("/opt/pw-browsers/chromium-1194/chrome-linux/chrome") ? "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" : undefined);
  return chromium.launch({ executablePath });
}

/** Starts `next start` on a free-ish port unless BASE_URL is given. Returns the URL and a stop function. */
export async function startSite(): Promise<{ baseURL: string; stop(): void }> {
  if (process.env.BASE_URL) return { baseURL: process.env.BASE_URL, stop() {} };
  const port = Number(process.env.EVAL_PORT ?? 3123);
  const baseURL = `http://localhost:${port}`;
  const child: ChildProcess = spawn("npx", ["next", "start", "-p", String(port)], {
    cwd: ROOT,
    stdio: "ignore",
    env: { ...process.env, AUTH_SECRET: "eval-only-not-a-real-secret", MONGODB_URI: "mongodb://127.0.0.1:9/eval" },
  });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${baseURL}/es`)).ok) return { baseURL, stop: () => child.kill() };
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error("`next start` no levantó en 60 s: ¿corriste `npm run build`?");
}
