// Writes src/config/lastmod.json: the real date each page's code or content last
// changed, taken from git (never today's date). Run it with the full history
// (`git fetch --unshallow` in a shallow clone) and commit the result:
//   node scripts/seo/lastmod.mjs
// Only pages whose content has its own source file get a date: each tool (the
// component file that ToolComponent.tsx loads for it) and the static pages.
// Everything else (home, categories, conversions, long tail) has no lastmod
// rather than a made-up one.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const git = (files) => {
  const found = files.filter((f) => existsSync(f));
  if (found.length === 0) return undefined;
  const out = execFileSync("git", ["log", "-1", "--format=%cs", "--", ...found], { encoding: "utf8" }).trim();
  return out || undefined;
};

const registry = readFileSync("src/components/tools/ToolComponent.tsx", "utf8");
const tools = {};
for (const m of registry.matchAll(/"([a-z0-9-]+)":\s*dynamic\(\(\)\s*=>\s*import\("\.\/([^"]+)"\)/g)) {
  const date = git([`src/components/tools/${m[2]}.tsx`, `src/components/tools/${m[2]}.ts`]);
  if (date) tools[m[1]] = date;
}

const app = "src/app/[locale]";
const ABOUT_TEXT_EDITED = "2026-12-09";
const LEGAL_UPDATED = /LEGAL_UPDATED\s*=\s*"(\d{4}-\d{2}-\d{2})"/.exec(readFileSync("src/config/legal.ts", "utf8"))?.[1];
const pages = {
  // The About text lives in messages/*.json (shared with everything else), so git
  // can't date it: this is the day it was last edited by hand (20.0c). Bump it
  // when the About text changes.
  about: ABOUT_TEXT_EDITED,
  // Terms and Privacy show LEGAL_UPDATED on the page, so the sitemap uses the same date.
  privacy: LEGAL_UPDATED,
  terms: LEGAL_UPDATED,
  contact: git([`${app}/contact/page.tsx`]),
  credits: git(["src/content/credits.json", "src/config/credits.ts"]),
};
for (const k of Object.keys(pages)) if (!pages[k]) delete pages[k];

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync("src/config/lastmod.json", JSON.stringify({ tools: sorted(tools), pages: sorted(pages) }, null, 2) + "\n");
console.log(`${Object.keys(tools).length} tools, ${Object.keys(pages).length} pages`);
