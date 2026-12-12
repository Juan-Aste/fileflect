// Empty files in the page (phase 22.18, closes point 15 of the phase 21 report).
// The bench looked for a button and never read the notice; this one picks a 0-byte file in each tool
// and writes down what the page shows, with a screenshot.
// Usage: npm run build, then
//   CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/empty-files.ts
// Writes docs/eval/resultados/archivos-vacios.json and docs/eval/capturas/vacio-<tool>.png.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchBrowser, pick, startSite } from "./browser";
import { ROOT } from "./fixtures";
import type { EvalFixture } from "./lib";

const empty = (name: string): EvalFixture => ({ kind: "broken", name, note: "archivo de 0 bytes", bytes: new Uint8Array(0), source: "generated" });

const targets = [
  { tool: "compress-image", path: "/es/comprimir-imagen", file: empty("empty.png") },
  { tool: "resize-image", path: "/es/redimensionar-imagen", file: empty("empty.png") },
  { tool: "create-epub", path: "/es/crear-epub", file: empty("empty.md") },
  { tool: "image-to-text", path: "/es/imagen-a-texto", file: empty("empty.png") },
];

const outDir = join(ROOT, "docs", "eval", "capturas");
mkdirSync(outDir, { recursive: true });
const site = await startSite();
const browser = await launchBrowser();
const rows: unknown[] = [];
try {
  for (const t of targets) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(site.baseURL + t.path, { waitUntil: "networkidle" });
    await pick(page, [t.file]);
    await page.waitForTimeout(1500);
    const alerts = await page.locator("main [role=alert]:not(:empty)").allInnerTexts();
    const main = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    const shown = /El archivo está vacío/.test(main);
    const buttons = await page.getByRole("button").allInnerTexts();
    await page.screenshot({ path: join(outDir, `vacio-${t.tool}.png`) });
    rows.push({ tool: t.tool, path: t.path, file: t.file.name, showsEmptyNotice: shown, alerts: alerts.map((a) => a.trim()), buttons: buttons.map((b) => b.trim()).filter(Boolean).slice(0, 12) });
    console.log(`${shown ? "ok " : "MAL"} ${t.tool}: ${alerts.map((a) => a.trim()).join(" | ") || main.slice(0, 160)}`);
    await context.close();
  }
  writeFileSync(join(ROOT, "docs", "eval", "resultados", "archivos-vacios.json"), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), rows }, null, 2) + "\n");
} finally {
  await browser.close();
  site.stop();
}
