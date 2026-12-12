// Browser bench (phase 21.2c). Usage:
//   npm run build
//   CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts [family ...]
// Writes docs/eval/resultados/<family>.json (or EVAL_OUT/<family>.json). Families: servidor-oficina, servidor-markup, servidor-pdfa, transcribir (22.19, for eval-prod.yml), pdf-editar, formatos-viejos, imagenes-navegador, comprimidos-navegador, cad-png, libros, ocr-escaneo, pdf-imagenes, audio, video, quitar-fondo.
// BASE_URL points it to an already running site; otherwise it starts `next start` on EVAL_PORT (3123).
import { launchBrowser, runBrowserCase, startSite, type BrowserCase } from "./browser";
import { archiveBrowserCase, archiveBrowserFixtures, dxfBrowserFixtures, dxfPngCase, imageBrowserGroup } from "./families/navegador";
import { createEpubCase, createEpubFixtures, epubCases, epubFixtures } from "./families/libros";
import { imageToTextCase, imageToTextFixtures, ocrPdfCases, ocrPdfFixtures, pdfPictureFixtures, pdfToPptxCase, extractImagesCase, scanDocCase, scanDocFixtures } from "./families/ocr";
import { audioCases, audioFixtures, legacyCases, legacyFixtures, videoCases, videoFixtures } from "./families/audiovideo";
import { pdfEditarCases, pdfEditarFixtures } from "./families/pdfeditar";
import { backgroundFixtures, removeBackgroundCase } from "./families/fondo";
import { markupServerCases, markupServerFixtures, officeServerCases, officeServerFixtures, pdfaServerCase, pdfaServerFixtures, speechFixtures, transcribeCases } from "./families/produccion";
import { ROOT } from "./fixtures";
import { type EvalFixture, type EvalResult, writeResults } from "./lib";

interface Group {
  cases: BrowserCase[];
  fixtures: () => Promise<EvalFixture[]>;
}

const families: Record<string, Group[]> = {
  audio: [{ cases: audioCases, fixtures: audioFixtures }],
  video: [{ cases: videoCases, fixtures: videoFixtures }],
  "formatos-viejos": [{ cases: legacyCases, fixtures: legacyFixtures }],
  "quitar-fondo": [{ cases: [removeBackgroundCase], fixtures: backgroundFixtures }],
  "ocr-escaneo": [
    { cases: [imageToTextCase], fixtures: imageToTextFixtures },
    { cases: ocrPdfCases, fixtures: ocrPdfFixtures },
    { cases: [scanDocCase], fixtures: scanDocFixtures },
  ],
  "pdf-editar": [{ cases: pdfEditarCases, fixtures: pdfEditarFixtures }],
  "pdf-imagenes": [{ cases: [pdfToPptxCase, extractImagesCase], fixtures: pdfPictureFixtures }],
  "imagenes-navegador": [imageBrowserGroup],
  "comprimidos-navegador": [{ cases: [archiveBrowserCase], fixtures: archiveBrowserFixtures }],
  "cad-png": [{ cases: [dxfPngCase], fixtures: dxfBrowserFixtures }],
  libros: [
    { cases: epubCases, fixtures: epubFixtures },
    { cases: [createEpubCase], fixtures: createEpubFixtures },
  ],
  // 22.19: what only the real site can measure (Gotenberg, the Whisper model's download). See eval-prod.yml.
  "servidor-oficina": [{ cases: officeServerCases, fixtures: officeServerFixtures }],
  "servidor-markup": [{ cases: markupServerCases, fixtures: markupServerFixtures }],
  "servidor-pdfa": [{ cases: [pdfaServerCase], fixtures: pdfaServerFixtures }],
  transcribir: [{ cases: transcribeCases, fixtures: speechFixtures }],
};

const wanted = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const only = process.env.EVAL_ONLY?.split(",");
const names = wanted.length ? wanted : Object.keys(families);
for (const n of names) {
  if (!families[n]) {
    console.error(`Familia desconocida: ${n} (hay: ${Object.keys(families).join(", ")})`);
    process.exit(1);
  }
}

const site = await startSite();
const browser = await launchBrowser();
try {
  for (const name of names) {
    const results: EvalResult[] = [];
    for (const group of families[name]!) {
      const fixtures = await group.fixtures();
      for (const fixture of fixtures) {
        for (const c of group.cases) {
          if (c.applies && !c.applies(fixture)) continue;
          if (only && !only.some((o) => c.tool.includes(o) || fixture.name.includes(o))) continue;
          const r = await runBrowserCase(browser, site.baseURL, c, fixture);
          results.push(r);
          const mark = r.outcome === "ok" ? (r.validation?.valid ? "ok " : "MAL") : "err";
          console.log(`${mark} ${name}/${c.tool} ← ${fixture.name} (${r.ms} ms) ${r.error ?? r.validation?.detail ?? ""}`);
        }
      }
    }
    console.log(`→ ${writeResults(ROOT, name, results)}`);
  }
} finally {
  await browser.close();
  site.stop();
}
