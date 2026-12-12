// Families measured against the real site from GitHub Actions (22.19, workflow eval-prod.yml, launched by hand
// by the owner): the tools that need Gotenberg (Office → PDF, Markdown/HTML/EPUB → PDF, PDF → PDF/A) and
// Transcribir audio (the Whisper model is downloaded by the browser). They go through the pages like a person,
// so they also run against a local `next start` (without Gotenberg the server tools answer with an error).
//
// Care with the real server: at most 3 files per tool, one after the other with a pause (SERVER_PAUSE_MS,
// default 4 s; the route allows 20 per minute per IP), nothing over 20 MB, and a 429 («rateLimited») is
// written in the JSON and the bench goes on (after waiting what Retry-After asks, up to 60 s).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { pick, type BrowserCase, type Driven, type Output } from "../browser";
import { fromRepo, ROOT, SHARED, textFixture } from "../fixtures";
import { capturesDir, type EvalFixture, type Validation } from "../lib";
import { wordErrorRate } from "../wer";
import { press } from "./navegador";
import { checkPdf, officeFixtures } from "./oficina";
import { createEpubFixtures, epubFixtures } from "./libros";

/** Nothing bigger goes to the server (the free plan allows 15 MB; the files here are far smaller). */
export const MAX_SERVER_BYTES = 20 * 1024 * 1024;
const PAUSE_MS = Number(process.env.SERVER_PAUSE_MS ?? 4000);

let nextServerCallAt = 0;

const safe = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\w.-]+/g, "_")
    .slice(0, 80);

/** Screenshot of the page as the case ended (the run's artifact keeps them). */
async function shot(page: Page, tool: string, fixture: EvalFixture) {
  try {
    const dir = capturesDir(ROOT);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: join(dir, `prod-${safe(tool)}-${safe(fixture.name)}.png`), fullPage: false });
  } catch {
    /* a missing screenshot does not fail the case */
  }
}

/** Waits for download links or a message: an alert in <main> (tools) or a failed row (the converter). */
async function settle(page: Page, timeout: number): Promise<Driven> {
  const links = page.locator("main a[download]");
  const alert = page.locator("main [role=alert]:not(:empty), main li .text-danger");
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await links.count()) {
      await page.waitForTimeout(300);
      const outputs: Output[] = [];
      for (let i = 0; i < (await links.count()); i++) {
        const link = links.nth(i);
        const name = (await link.getAttribute("download")) ?? `file-${i}`;
        const base64 = await link.evaluate(async (a: HTMLAnchorElement) => {
          const bytes = new Uint8Array(await (await fetch(a.href)).arrayBuffer());
          let binary = "";
          for (let j = 0; j < bytes.length; j += 0x8000) binary += String.fromCharCode(...bytes.subarray(j, j + 0x8000));
          return btoa(binary);
        });
        outputs.push({ name, bytes: new Uint8Array(Buffer.from(base64, "base64")) });
      }
      return { outputs };
    }
    if (await alert.count()) {
      const text = (await alert.first().innerText()).replace(/\s+/g, " ").trim();
      if (text) return { error: text };
    }
    await page.waitForTimeout(250);
  }
  return { error: `__timeout__ sin resultado ni mensaje en ${Math.round(timeout / 1000)} s` };
}

interface ServerCaseOptions {
  tool: string;
  path: string;
  button: string;
  files: string[];
  validate?(fixture: EvalFixture, pdf: Uint8Array): Promise<Validation>;
}

/** A tool page that sends the file to our server (Gotenberg behind it). */
function serverCase({ tool, path, button, files, validate }: ServerCaseOptions): BrowserCase {
  return {
    tool,
    path,
    applies: (f) => files.includes(f.name) && f.bytes.length <= MAX_SERVER_BYTES,
    async drive(page, f) {
      const wait = nextServerCallAt - Date.now();
      if (wait > 0) await page.waitForTimeout(wait);
      const limited: string[] = [];
      page.on("response", (r) => {
        if (r.status() === 429 && new URL(r.url()).pathname.startsWith("/api/")) limited.push(r.headers()["retry-after"] ?? "?");
      });
      await pick(page, [f]);
      const pressed = await press(page, button);
      const driven = pressed ?? (await settle(page, 150_000));
      await shot(page, tool, f);
      const retry = Number(limited[0]);
      nextServerCallAt = Date.now() + Math.max(PAUSE_MS, limited.length ? Math.min(60, Number.isFinite(retry) ? retry : 60) * 1000 : 0);
      if (limited.length) return { error: `rateLimited (429, Retry-After ${limited[0]} s): ${"error" in driven ? driven.error : "con resultado"}` };
      return driven;
    },
    async validate(f, outputs) {
      const pdf = outputs.find((o) => o.name.toLowerCase().endsWith(".pdf"));
      if (!pdf) return { valid: false, detail: `sin PDF en la salida: ${outputs.map((o) => o.name).join(", ")}` };
      const base = await checkPdf(pdf.bytes);
      const q = qpdfCheck(pdf.bytes);
      const extra = validate ? await validate(f, pdf.bytes) : undefined;
      return {
        valid: base.valid && q.ok !== false && (extra?.valid ?? true),
        detail: `${pdf.name}: ${base.detail}; qpdf ${q.detail}${extra ? `; ${extra.detail}` : ""}`,
        metrics: extra?.metrics,
      };
    },
  };
}

/** `qpdf --check` (exit 0 ok, 3 warnings, 2 errors); null when qpdf is not installed. */
function qpdfCheck(bytes: Uint8Array): { ok: boolean | null; detail: string } {
  const file = join(mkdtempSync(join(tmpdir(), "eval-qpdf-")), "out.pdf");
  writeFileSync(file, bytes);
  const r = spawnSync("qpdf", ["--check", file], { encoding: "utf8" });
  if (r.error) return { ok: null, detail: "no instalado" };
  return { ok: r.status === 0 || r.status === 3, detail: r.status === 0 ? "sin errores" : r.status === 3 ? "con avisos" : `ERRORES: ${(r.stdout + r.stderr).split("\n").slice(-3).join(" ").slice(0, 120)}` };
}

// ---------------------------------------------------------------- Office → PDF (Gotenberg, LibreOffice)

const officeTools: ServerCaseOptions[] = [
  { tool: "word-to-pdf", path: "/es/word-a-pdf", button: "Convertir", files: ["document.docx", "large-docx-6000-paragraphs.docx", "truncated.docx"] },
  { tool: "excel-to-pdf", path: "/es/excel-a-pdf", button: "Convertir", files: ["spreadsheet.xlsx", "workbook.xlsx", "large-xlsx-50000-rows.xlsx"] },
  { tool: "powerpoint-to-pdf", path: "/es/powerpoint-a-pdf", button: "Convertir", files: ["slides.pptx"] },
  // OpenDocument: one page per format, one file each (3 in all).
  { tool: "odt-to-pdf", path: "/es/odt-a-pdf", button: "Convertir", files: ["document.odt"] },
  { tool: "ods-to-pdf", path: "/es/ods-a-pdf", button: "Convertir", files: ["spreadsheet.ods"] },
  { tool: "odp-to-pdf", path: "/es/odp-a-pdf", button: "Convertir", files: ["slides.odp"] },
];
export const officeServerCases = officeTools.map(serverCase);
export const officeServerFixtures = async () => {
  const wanted = new Set(officeTools.flatMap((t) => t.files));
  return (await officeFixtures()).filter((f) => wanted.has(f.name));
};

// ---------------------------------------------------------------- Markdown / HTML / EPUB → PDF (Gotenberg, Chromium)

const bigHtml = () =>
  `<!doctype html><html><head><meta charset="utf-8"><title>Tabla grande</title></head><body><h1>Tabla grande</h1><table>${Array.from(
    { length: 8000 },
    (_, i) => `<tr><td>${i + 1}</td><td>Fila ${i + 1} con ñandú y café</td><td>${(i * 7.31).toFixed(2)}</td></tr>`,
  ).join("")}</table></body></html>`;

export async function markupServerFixtures(): Promise<EvalFixture[]> {
  const md = (await createEpubFixtures()).filter((f) => ["document.md", "large-400-chapters.md"].includes(f.name));
  const epub = (await epubFixtures()).filter((f) => ["book.epub", "book-epub2.epub", "large-400-chapters.epub"].includes(f.name));
  return [
    ...md,
    textFixture("rare", "rare-unicode.md", "Markdown con chino, árabe, emoji y una tabla", `# Prueba 中文\n\nمرحبا بالعالم 🦜 — ñandú, café.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n`),
    fromRepo("common", "page.html", "página HTML del repo (con un script que no debe imprimirse)", join(SHARED, "page.html")),
    textFixture("large", "large-table-8000-rows.html", "HTML con una tabla de 8.000 filas (~600 KB), generado", bigHtml()),
    textFixture("broken", "deep-nesting.html", "3.000 <div> anidados (la ruta lo rechaza)", "<div>".repeat(3000)),
    ...epub,
  ];
}

export const markupServerCases: BrowserCase[] = [
  serverCase({ tool: "markdown-to-pdf", path: "/es/markdown-a-pdf", button: "Convertir a PDF", files: ["document.md", "large-400-chapters.md", "rare-unicode.md"] }),
  serverCase({ tool: "html-to-pdf", path: "/es/html-a-pdf", button: "Convertir a PDF", files: ["page.html", "large-table-8000-rows.html", "deep-nesting.html"] }),
  serverCase({ tool: "epub-to-pdf", path: "/es/epub-a-pdf", button: "Convertir a PDF", files: ["book.epub", "book-epub2.epub", "large-400-chapters.epub"] }),
];

// ---------------------------------------------------------------- PDF → PDF/A (Gotenberg, LibreOffice)

/**
 * veraPDF (GPLv3+ / MPLv2+, run as a separate program: nothing is linked or shipped) when the workflow could
 * start its Docker image (VERAPDF_IMAGE); else only the XMP marker, pdf.js and qpdf.
 */
function veraPdf(bytes: Uint8Array): { pass: boolean | null; detail: string } {
  const image = process.env.VERAPDF_IMAGE;
  if (!image) return { pass: null, detail: "veraPDF no disponible" };
  const dir = mkdtempSync(join(tmpdir(), "eval-verapdf-"));
  writeFileSync(join(dir, "out.pdf"), bytes);
  try {
    const out = execFileSync("docker", ["run", "--rm", "--network", "none", "-v", `${dir}:/data:ro`, image, "--format", "text", "/data/out.pdf"], { encoding: "utf8", timeout: 120_000 });
    const line = out.split("\n").find((l) => /^(PASS|FAIL)\b/.test(l.trim()))?.trim() ?? out.trim().slice(0, 120);
    return { pass: line.startsWith("PASS") ? true : line.startsWith("FAIL") ? false : null, detail: `veraPDF: ${line.replace(dir, "")}` };
  } catch (error) {
    // veraPDF exits non-zero when the file does not conform; its report is still on stdout.
    const stdout = String((error as { stdout?: string }).stdout ?? "");
    const line = stdout.split("\n").find((l) => /^(PASS|FAIL)\b/.test(l.trim()))?.trim();
    if (line) return { pass: line.startsWith("PASS"), detail: `veraPDF: ${line}` };
    return { pass: null, detail: `veraPDF no pudo correr: ${String(error).slice(0, 100)}` };
  }
}

export async function pdfaServerFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "document.pdf", "3 páginas de texto (pdf-lib)", join(SHARED, "document.pdf")),
    fromRepo("common", "document-images.pdf", "2 páginas con una foto JPG", join(SHARED, "document-images.pdf")),
    fromRepo("broken", "truncated.pdf", "PDF cortado", join(SHARED, "corrupt", "truncated.pdf")),
  ];
}

export const pdfaServerCase = serverCase({
  tool: "pdf-to-pdfa",
  path: "/es/pdf-a-pdfa",
  button: "Convertir a PDF/A",
  files: ["document.pdf", "document-images.pdf", "truncated.pdf"],
  async validate(_f, pdf) {
    const latin = Buffer.from(pdf).toString("latin1");
    const part = /pdfaid:part(?:>|=")(\d)/.exec(latin)?.[1];
    const conformance = /pdfaid:conformance(?:>|=")([ABU])/i.exec(latin)?.[1];
    const vera = veraPdf(pdf);
    return {
      valid: !!part && vera.pass !== false,
      detail: `${part ? `marca PDF/A-${part}${conformance?.toLowerCase() ?? ""}` : "SIN marca pdfaid en el XMP"}; ${vera.detail}`,
      metrics: { pdfaPart: part ?? "", veraPdf: vera.pass === null ? "no medido" : vera.pass ? "PASS" : "FAIL" },
    };
  },
});

// ---------------------------------------------------------------- Transcribir audio (Whisper in the browser)

interface Speech {
  name: string;
  lang: "en" | "es";
  voice: string;
  speed: number;
  text: string;
}

// The first two are the texts of scripts/fixtures/speech.sh; the third is longer (two 30 s windows, ~37 s).
const speeches: Speech[] = [
  { name: "speech-en-6s.wav", lang: "en", voice: "en", speed: 160, text: "Hello, this is a short transcription test. The quick brown fox jumps over the lazy dog." },
  {
    name: "speech-es-34s.wav",
    lang: "es",
    voice: "es",
    speed: 135,
    text: "Hola, esta es una prueba de transcripción de Fileflect. El veloz murciélago hindú comía feliz cardillo y kiwi. La cigüeña tocaba el saxofón detrás del palenque de paja. Hoy es un buen día para convertir archivos en el navegador, sin subir nada a ningún servidor. Los números uno, dos, tres, cuatro y cinco se dicen en voz alta. Gracias por escuchar esta grabación de prueba, que dura un poco más de treinta segundos para probar los trozos.",
  },
  {
    name: "speech-en-largo.wav",
    lang: "en",
    voice: "en-us",
    speed: 150,
    text: "This recording checks how well the browser can turn speech into text. Every file stays on the computer, and nothing is sent to a server. The model is downloaded once and kept in the cache, so the second time is faster. We read a few ordinary sentences about the weather, the city and the market. It was a cold morning, and the streets were still wet after the rain. People walked to work with coffee in their hands, and the buses were full. At the market, a woman sold apples, oranges and fresh bread. Thank you for listening to this longer test.",
  },
];

const audioSeconds = new Map<string, number>();
const references = new Map<string, Speech>();

/** WAV files spoken by espeak-ng (apt install espeak-ng), 16 kHz mono, at most 60 s each. */
export async function speechFixtures(): Promise<EvalFixture[]> {
  if (spawnSync("espeak-ng", ["--version"]).error) throw new Error("Falta espeak-ng (apt install espeak-ng) para generar los audios de Transcribir");
  const dir = mkdtempSync(join(tmpdir(), "eval-speech-"));
  return speeches.map((s) => {
    const raw = join(dir, `raw-${s.name}`);
    const out = join(dir, s.name);
    execFileSync("espeak-ng", ["-v", s.voice, "-s", String(s.speed), "-w", raw, s.text]);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-ac", "1", "-ar", "16000", out]);
    const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], { encoding: "utf8" }).trim());
    if (!(seconds > 0 && seconds <= 60)) throw new Error(`${s.name} dura ${seconds} s (máximo 60)`);
    audioSeconds.set(s.name, seconds);
    references.set(s.name, s);
    return { kind: "common" as const, name: s.name, note: `voz espeak-ng (${s.voice}) de ${seconds.toFixed(1)} s, texto conocido`, bytes: new Uint8Array(readFileSync(out)), source: "generated" };
  });
}

/** Model requests: the Hugging Face URL (or our mirror's, same layout) of the first request of each redirect chain. */
const MODEL_URL = /\/onnx-community\/whisper-/;

interface TranscribeRun {
  modelBytes: number;
  modelFiles: number;
  modelHosts: Set<string>;
  announcedMb: number | null;
  totalMs: number;
  downloadMs: number;
}
const runs = new Map<string, TranscribeRun>();

function transcribeCase(model: "Rápido" | "Preciso", files: string[]): BrowserCase {
  const tool = `audio-to-text (${model})`;
  return {
    tool,
    path: "/es/transcribir-audio-a-texto",
    applies: (f) => files.includes(f.name),
    async drive(page, f) {
      const run: TranscribeRun = { modelBytes: 0, modelFiles: 0, modelHosts: new Set(), announcedMb: null, totalMs: 0, downloadMs: 0 };
      runs.set(`${tool}|${f.name}`, run);
      let start = 0;
      // The worker downloads the model: listen on the context, which sees the worker's requests too.
      page.context().on("requestfinished", (request) => {
        // Only the last request of a redirect chain carries the file.
        if (request.redirectedTo()) return;
        let first = request;
        while (first.redirectedFrom()) first = first.redirectedFrom()!;
        if (!MODEL_URL.test(first.url())) return;
        void request
          .sizes()
          .then((s) => {
            run.modelBytes += s.responseBodySize;
            run.modelFiles += 1;
            run.modelHosts.add(new URL(request.url()).hostname);
            if (start) run.downloadMs = Math.round(performance.now() - start);
          })
          .catch(() => {});
      });
      await pick(page, [f]);
      try {
        await page.getByText(/duración \d+:\d\d/).first().waitFor({ timeout: 30_000 });
      } catch {
        return { error: `la página no leyó la duración: ${(await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 160)}` };
      }
      if (model === "Preciso") await page.getByText(/^Preciso/).click();
      const lang = references.get(f.name)?.lang;
      if (lang) await page.getByLabel("Idioma del audio").selectOption(lang);
      // What the page says it will download before asking (nothing is downloaded until the button).
      const notice = await page
        .getByText(/La primera vez se descargan [\d.,]+ MB/)
        .first()
        .innerText({ timeout: 5000 })
        .catch(() => "");
      const mb = /descargan ([\d.,]+) MB/.exec(notice)?.[1];
      run.announcedMb = mb ? Number(mb.replace(",", ".")) : null;
      start = performance.now();
      const pressed = await press(page, "Transcribir");
      if (pressed) return pressed;
      const box = page.getByLabel("Transcripción");
      const alert = page.locator("main [role=alert]:not(:empty)");
      const deadline = Date.now() + 15 * 60_000;
      while (Date.now() < deadline) {
        if (await box.count()) {
          run.totalMs = Math.round(performance.now() - start);
          const text = await box.inputValue();
          await shot(page, tool, f);
          return { outputs: [{ name: f.name.replace(/\.wav$/, ".txt"), bytes: new TextEncoder().encode(text) }] };
        }
        if (await alert.count()) {
          const text = (await alert.first().innerText()).trim();
          if (text) {
            await shot(page, tool, f);
            return { error: text };
          }
        }
        await page.waitForTimeout(250);
      }
      await shot(page, tool, f);
      return { error: "__timeout__ sin transcripción en 15 min" };
    },
    async validate(f, [out]) {
      const ref = references.get(f.name)!;
      const run = runs.get(`${tool}|${f.name}`)!;
      const text = new TextDecoder().decode(out!.bytes);
      const wer = Math.round(wordErrorRate(ref.text, text) * 1000) / 1000;
      const seconds = audioSeconds.get(f.name)!;
      const perMinute = (ms: number) => Math.round(ms / (seconds / 60));
      const modelMb = Math.round((run.modelBytes / 1048576) * 10) / 10;
      const inferenceMs = Math.max(0, run.totalMs - run.downloadMs);
      return {
        // A synthetic voice with a known text: more than 30 % of the words wrong is a bad transcription.
        valid: wer <= 0.3,
        detail: `WER ${(wer * 100).toFixed(1)} %, ${seconds.toFixed(1)} s de audio, ${run.totalMs} ms (descarga ~${run.downloadMs} ms + transcripción ~${inferenceMs} ms), modelo ${modelMb} MB en ${run.modelFiles} archivos desde ${[...run.modelHosts].join(", ") || "?"}, aviso previo ${run.announcedMb ?? "NINGUNO"} MB; «${text.replace(/\s+/g, " ").slice(0, 120)}»`,
        metrics: {
          wer,
          audioSeconds: Math.round(seconds * 10) / 10,
          totalMs: run.totalMs,
          msPerAudioMinute: perMinute(run.totalMs),
          inferenceMsPerAudioMinute: perMinute(inferenceMs),
          modelBytes: run.modelBytes,
          modelFiles: run.modelFiles,
          announcedMb: run.announcedMb ?? "ninguno",
          modelHosts: [...run.modelHosts].join(","),
        },
      };
    },
  };
}

export const transcribeCases: BrowserCase[] = [
  transcribeCase("Rápido", ["speech-en-6s.wav", "speech-es-34s.wav", "speech-en-largo.wav"]),
  transcribeCase("Preciso", ["speech-es-34s.wav"]),
];
