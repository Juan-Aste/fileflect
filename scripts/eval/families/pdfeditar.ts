// Edit PDF, Sign PDF and Fill PDF form, through the page (phase 22.17). The three tools run only in the browser
// (pdf.js to draw the pages, pdf-lib to write the result), so the bench drives the compiled site with Chromium the
// way a person would: pick the file, wait for the editor, put a text and a highlight / draw a signature and tap the
// page / type in a field, press the save button and read the file behind the download link.
//
// Independent validators: pdf.js (page count, text, drawn images, field values, rotation) and poppler's `pdftoppm`
// (did the highlight paint pixels that were not there before). The motor's own library (pdf-lib) is never used to check.
// `ms` of every row is the whole case; the detail adds how long the editor took to open the file and to save it.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { collect, pick, type BrowserCase, type Driven, type Output } from "../browser";
import { fromRepo, pdfFixtures, SHARED } from "../fixtures";
import type { EvalFixture, Validation } from "../lib";

const MARKER = "Eval-editado-4821";
const PASSWORD = "clave-eval";
const NAME_VALUE = "Ana Pérez";
const timing = new Map<string, { openMs?: number; saveMs?: number }>();
const note = (tool: string, f: EvalFixture) => {
  const key = `${tool}|${f.name}`;
  if (!timing.has(key)) timing.set(key, {});
  return timing.get(key)!;
};
const timed = (tool: string, f: EvalFixture) => {
  const t = timing.get(`${tool}|${f.name}`);
  return t ? ` · abrir ${t.openMs ?? "?"} ms, guardar ${t.saveMs ?? "?"} ms` : "";
};

// ---------------------------------------------------------------- fixtures

async function rotatedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 3; i++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Pagina girada numero ${i + 1} del documento de prueba`, { x: 60, y: 780, size: 14, font });
    if (i === 0) page.setRotation(degrees(90));
  }
  return doc.save();
}

/** 30 pages with 6 text fields each (campo0 … campo179): a big AcroForm. */
async function bigFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  for (let p = 0; p < 30; p++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Formulario grande, pagina ${p + 1}`, { x: 40, y: 800, size: 14, font });
    for (let k = 0; k < 6; k++) {
      const field = form.createTextField(`campo${p * 6 + k}`);
      field.addToPage(page, { x: 40, y: 740 - k * 60, width: 300, height: 24 });
    }
  }
  return doc.save();
}

/** document.pdf encrypted with a user password using the native qpdf (never with the code under test). */
function encryptedPdf(): Uint8Array | undefined {
  const dir = mkdtempSync(join(tmpdir(), "eval-enc-"));
  try {
    execFileSync("qpdf", ["--encrypt", PASSWORD, PASSWORD, "256", "--", join(SHARED, "document.pdf"), join(dir, "out.pdf")]);
    return new Uint8Array(readFileSync(join(dir, "out.pdf")));
  } catch {
    return undefined;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function pdfEditarFixtures(): Promise<EvalFixture[]> {
  const shared = await pdfFixtures();
  const get = (name: string) => shared.find((f) => f.name === name)!;
  const generated = (kind: EvalFixture["kind"], name: string, note: string, bytes: Uint8Array): EvalFixture => ({ kind, name, note, bytes, source: "generated" });
  const encrypted = encryptedPdf();
  return [
    get("document.pdf"),
    get("document-images.pdf"),
    fromRepo("common", "document-1page.pdf", "1 página de texto", join(SHARED, "document-1page.pdf")),
    get("scan.pdf"),
    generated("rare", "rotated.pdf", "3 páginas, la primera con /Rotate 90", await rotatedPdf()),
    get("form-sample.pdf"),
    get("form-xfa.pdf"),
    generated("large", "big-form.pdf", "formulario de 30 páginas y 180 campos de texto", await bigFormPdf()),
    get("large-300-pages.pdf"),
    get("large-12-photos.pdf"),
    ...(encrypted ? [generated("rare", "encrypted.pdf", "document.pdf con contraseña de apertura (AES-256)", encrypted)] : []),
    get("broken-truncated.pdf"),
    get("broken-garbage.pdf"),
    generated("broken", "empty.pdf", "PDF de 0 bytes", new Uint8Array(0)),
  ];
}

// ---------------------------------------------------------------- independent readers

/** What the input looks like once opened: the encrypted fixture is compared with the plain file it was made from. */
const reference = (f: EvalFixture): Uint8Array => (f.name === "encrypted.pdf" ? new Uint8Array(readFileSync(join(SHARED, "document.pdf"))) : f.bytes);

/** Whether pdf.js refuses to open the bytes without a password. */
async function needsPassword(bytes: Uint8Array): Promise<boolean> {
  try {
    const doc = await openPdf(bytes);
    await doc.close();
    return false;
  } catch (error) {
    return (error as { name?: string }).name === "PasswordException";
  }
}
const lockNote = async (f: EvalFixture, out: Uint8Array) => (f.name === "encrypted.pdf" ? ` · el archivo guardado ${(await needsPassword(out)) ? "conserva" : "NO conserva"} la contraseña` : "");

async function openPdf(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  return Object.assign(doc, { close: () => task.destroy() });
}

async function safe<T>(bytes: Uint8Array, read: (doc: Awaited<ReturnType<typeof openPdf>>) => Promise<T>): Promise<T | undefined> {
  let doc: Awaited<ReturnType<typeof openPdf>> | undefined;
  try {
    doc = await openPdf(bytes);
    return await read(doc);
  } catch {
    return undefined;
  } finally {
    await doc?.close();
  }
}

const pageCount = (bytes: Uint8Array) => safe(bytes, async (d) => d.numPages);
const pageText = (bytes: Uint8Array, n: number) =>
  safe(bytes, async (d) => ((await (await d.getPage(n)).getTextContent()).items as { str?: string }[]).map((t) => t.str ?? "").join(" "));
const pageRotation = (bytes: Uint8Array, n: number) => safe(bytes, async (d) => (await d.getPage(n)).rotate);

/** Images drawn on each page: center and width as fractions of the visible page (origin top-left). */
async function placedImages(bytes: Uint8Array, onlyPage = 0) {
  return (
    (await safe(bytes, async (doc) => {
      const { OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const out: { page: number; x: number; y: number; width: number }[] = [];
      const page = await doc.getPage(onlyPage + 1);
      const viewport = page.getViewport({ scale: 1 });
      const ops = await page.getOperatorList();
      const stack: number[][] = [];
      let m = [1, 0, 0, 1, 0, 0];
      const mul = (a: number[], b: number[]) => [
        a[0]! * b[0]! + a[1]! * b[2]!,
        a[0]! * b[1]! + a[1]! * b[3]!,
        a[2]! * b[0]! + a[3]! * b[2]!,
        a[2]! * b[1]! + a[3]! * b[3]!,
        a[4]! * b[0]! + a[5]! * b[2]! + b[4]!,
        a[4]! * b[1]! + a[5]! * b[3]! + b[5]!,
      ];
      ops.fnArray.forEach((fn, i) => {
        if (fn === OPS.save) stack.push(m);
        else if (fn === OPS.restore) m = stack.pop() ?? [1, 0, 0, 1, 0, 0];
        else if (fn === OPS.transform) m = mul(ops.argsArray[i] as number[], m);
        else if (fn === OPS.paintImageXObject) {
          const pt = (u: number, v: number) => viewport.convertToViewportPoint(u * m[0]! + v * m[2]! + m[4]!, u * m[1]! + v * m[3]! + m[5]!) as number[];
          const [x0, y0] = pt(0, 0) as [number, number];
          const [x1, y1] = pt(1, 1) as [number, number];
          out.push({ page: onlyPage, x: (x0 + x1) / 2 / viewport.width, y: (y0 + y1) / 2 / viewport.height, width: Math.abs(x1 - x0) / viewport.width });
        }
      });
      return out;
    })) ?? []
  );
}

/** Field name → value as pdf.js reads the widgets (first page with the field wins). */
async function fieldValues(bytes: Uint8Array): Promise<Record<string, unknown>> {
  return (
    (await safe(bytes, async (doc) => {
      const values: Record<string, unknown> = {};
      for (let i = 1; i <= doc.numPages; i++) {
        for (const a of await (await doc.getPage(i)).getAnnotations()) if (a.fieldName) values[a.fieldName] ??= a.fieldValue;
      }
      return values;
    })) ?? {}
  );
}

/** Page 1 at 72 dpi as raw RGB (poppler). */
async function renderFirstPage(bytes: Uint8Array) {
  const dir = mkdtempSync(join(tmpdir(), "eval-px-"));
  try {
    writeFileSync(join(dir, "in.pdf"), bytes);
    execFileSync("pdftoppm", ["-r", "72", "-f", "1", "-l", "1", "-png", "-singlefile", join(dir, "in.pdf"), join(dir, "out")], { stdio: "ignore" });
    const { data, info } = await sharp(readFileSync(join(dir, "out.png"))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    return undefined;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Whether the pixels around the fraction (fx, fy) of page 1 are different in the output than in the input. */
async function paintedChange(before: Uint8Array, after: Uint8Array, fx: number, fy: number) {
  const [a, b] = [await renderFirstPage(before), await renderFirstPage(after)];
  if (!a || !b || a.width !== b.width || a.height !== b.height) return undefined;
  const cx = Math.round(fx * a.width);
  const cy = Math.round(fy * a.height);
  let max = 0;
  for (let dy = -5; dy <= 5; dy++)
    for (let dx = -5; dx <= 5; dx++) {
      const i = ((cy + dy) * a.width + cx + dx) * 3;
      for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(a.data[i + c]! - b.data[i + c]!));
    }
  return max > 15;
}

// ---------------------------------------------------------------- page helpers

const OPEN_TIMEOUT = 120_000;
const SAVE_TIMEOUT = 180_000;

/** Waits until one of the locators is visible; returns its index, or the text of an alert (index -1). */
async function firstOf(page: Page, targets: Locator[], timeout: number): Promise<{ index: number } | { error: string }> {
  const alert = page.locator("main [role=alert]:not(:empty)");
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (let i = 0; i < targets.length; i++) if (await targets[i]!.first().isVisible().catch(() => false)) return { index: i };
    if (await alert.count()) {
      const text = (await alert.first().innerText()).trim();
      if (text) return { error: text };
    }
    // An empty file is explained in its row of the file list, not in an alert.
    if (await page.getByText("El archivo está vacío").count()) return { error: "El archivo está vacío" };
    await page.waitForTimeout(150);
  }
  const text = (await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 120);
  return { error: `__timeout__ el editor no apareció ni mostró un mensaje: ${text}` };
}

/** Like `firstOf`, but when the page asks for the opening password types it (the same one the fixture was encrypted with). */
async function firstOfUnlocking(page: Page, targets: Locator[], timeout: number): Promise<{ index: number } | { error: string }> {
  const password = page.locator('main input[type="password"]');
  const seen = await firstOf(page, [...targets, password], timeout);
  if ("error" in seen || seen.index < targets.length) return seen;
  await password.first().fill(PASSWORD);
  await page.getByRole("button", { name: "Abrir PDF", exact: true }).click();
  return firstOf(page, targets, timeout);
}

/** Page fractions (origin top-left) → screen pixels on the editing surface, with the surface centered in the view. */
async function surfacePoint(page: Page, fx: number, fy: number) {
  const surface = page.getByTestId("edit-surface");
  await surface.evaluate((el) => {
    const top = document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 0;
    const r = el.getBoundingClientRect();
    window.scrollBy({ top: r.top + r.height / 2 - (top + window.innerHeight) / 2, behavior: "instant" });
  });
  const box = (await surface.boundingBox())!;
  return { x: box.x + fx * box.width, y: box.y + fy * box.height };
}

async function dragOnSurface(page: Page, from: [number, number], to: [number, number]) {
  const a = await surfacePoint(page, ...from);
  const b = await surfacePoint(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 5, a.y + ((b.y - a.y) * i) / 5);
  await page.mouse.up();
}

const toolButton = (page: Page, name: string) => page.getByRole("toolbar").getByRole("button", { name, exact: true });
const chooseMode = (page: Page, label: string) => page.locator("label").filter({ hasText: label }).first().click();

/** Presses the save button and reads the download link; the time of the press to the link goes to `saveMs`. */
async function save(page: Page, name: string, tool: string, f: EvalFixture): Promise<Driven> {
  const start = performance.now();
  await page.getByRole("button", { name, exact: true }).click();
  const driven = await collect(page, SAVE_TIMEOUT);
  note(tool, f).saveMs = Math.round(performance.now() - start);
  return driven;
}

// ---------------------------------------------------------------- Edit PDF

const EDIT = "edit-pdf";

function editCase(): BrowserCase {
  return {
    tool: EDIT,
    path: "/es/editar-pdf",
    async drive(page, f) {
      const start = performance.now();
      await pick(page, [f]);
      const surface = page.getByTestId("edit-surface");
      const seen = await firstOfUnlocking(page, [surface], OPEN_TIMEOUT);
      if ("error" in seen) return seen;
      note(EDIT, f).openMs = Math.round(performance.now() - start);
      for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Alejar" }).click();
      await toolButton(page, "Texto").click();
      const p = await surfacePoint(page, 0.15, 0.4);
      await page.mouse.click(p.x, p.y);
      await page.getByRole("textbox", { name: "Texto" }).fill(MARKER);
      await toolButton(page, "Resaltar").click();
      await dragOnSurface(page, [0.1, 0.7], [0.5, 0.74]);
      return save(page, "Guardar PDF", EDIT, f);
    },
    async validate(f, [out]) {
      return validateEdited(EDIT, f, out!, { text: true, highlight: [0.3, 0.72] });
    },
  };
}

function editPagesCase(): BrowserCase {
  return {
    tool: "edit-pdf-páginas",
    path: "/es/editar-pdf",
    applies: (f) => ["document.pdf", "document-images.pdf", "rotated.pdf", "encrypted.pdf", "large-300-pages.pdf"].includes(f.name),
    async drive(page, f) {
      const start = performance.now();
      await pick(page, [f]);
      const seen = await firstOfUnlocking(page, [page.getByTestId("edit-surface")], OPEN_TIMEOUT);
      if ("error" in seen) return seen;
      await chooseMode(page, "Organizar páginas");
      const thumbs = page.getByRole("img", { name: /^Página \d+$/ });
      await thumbs.first().waitFor({ timeout: OPEN_TIMEOUT });
      note("edit-pdf-páginas", f).openMs = Math.round(performance.now() - start);
      await page.getByRole("button", { name: "Girar página 1", exact: true }).click();
      await page.getByRole("button", { name: "Eliminar página 2", exact: true }).click();
      return save(page, "Guardar PDF", "edit-pdf-páginas", f);
    },
    async validate(f, [out]) {
      const [before, after] = [await pageCount(reference(f)), await pageCount(out!.bytes)];
      const [r0, r1] = [await pageRotation(reference(f), 1), await pageRotation(out!.bytes, 1)];
      const ok = before !== undefined && after === before - 1 && r0 !== undefined && r1 === (r0 + 90) % 360;
      return { valid: ok, detail: `${before} → ${after} págs. (esperado ${before! - 1}), pág. 1 girada ${r0}° → ${r1}° (esperado ${(r0! + 90) % 360}°)${timed("edit-pdf-páginas", f)}${await lockNote(f, out!.bytes)}` };
    },
  };
}

async function validateEdited(tool: string, f: EvalFixture, out: Output, want: { text: boolean; highlight: [number, number] }): Promise<Validation> {
  const input = reference(f);
  const [before, after] = [await pageCount(input), await pageCount(out.bytes)];
  const marker = (await pageText(out.bytes, 1))?.includes(MARKER);
  const originalWords = ((await pageText(input, 1)) ?? "").split(/\s+/).filter(Boolean).slice(0, 8);
  const outText = (await pageText(out.bytes, 1)) ?? "";
  const kept = originalWords.length === 0 || originalWords.every((w) => outText.includes(w));
  const highlight = await paintedChange(input, out.bytes, ...want.highlight);
  const ok = before !== undefined && after === before && !!marker && kept && highlight === true;
  const yn = (v: boolean | undefined) => (v === undefined ? "no se pudo medir" : v ? "sí" : "NO");
  return {
    valid: ok,
    detail: `${after} págs. (entrada ${before}); texto agregado: ${yn(marker)}; texto original intacto: ${yn(kept)}; resaltado pintado: ${yn(highlight)}${timed(tool, f)}${await lockNote(f, out.bytes)}`,
  };
}

// ---------------------------------------------------------------- Sign PDF

const SIGN = "sign-pdf";
const SIGN_AT = { x: 0.25, y: 0.8 };

function signCase(): BrowserCase {
  return {
    tool: SIGN,
    path: "/es/firmar-pdf",
    async drive(page, f) {
      const start = performance.now();
      await pick(page, [f]);
      const pad = page.getByRole("img", { name: "Recuadro para dibujar la firma" });
      const seen = await firstOfUnlocking(page, [pad], OPEN_TIMEOUT);
      if ("error" in seen) return seen;
      await pad.scrollIntoViewIfNeeded();
      const box = (await pad.boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.7);
      await page.mouse.down();
      for (let i = 1; i <= 20; i++) await page.mouse.move(box.x + box.width * (0.1 + i * 0.04), box.y + box.height * (0.7 - Math.sin(i / 3) * 0.4));
      await page.mouse.up();
      await page.getByRole("button", { name: "Usar esta firma" }).click();
      const preview = page.getByTestId("sign-preview");
      const shown = await firstOf(page, [preview.getByRole("img", { name: /^Página \d+$/ })], OPEN_TIMEOUT);
      if ("error" in shown) return shown;
      note(SIGN, f).openMs = Math.round(performance.now() - start);
      await preview.scrollIntoViewIfNeeded();
      const area = (await preview.boundingBox())!;
      await page.mouse.click(area.x + area.width * SIGN_AT.x, area.y + area.height * SIGN_AT.y);
      return save(page, "Firmar y descargar", SIGN, f);
    },
    async validate(f, [out]) {
      const [before, after] = [await pageCount(reference(f)), await pageCount(out!.bytes)];
      const [imgsBefore, imgsAfter] = [await placedImages(reference(f)), await placedImages(out!.bytes)];
      const added = imgsAfter.filter((a) => !imgsBefore.some((b) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.width - b.width) < 0.01));
      const sig = added.find((a) => Math.abs(a.x - SIGN_AT.x) < 0.05 && Math.abs(a.y - SIGN_AT.y) < 0.05);
      const ok = before !== undefined && after === before && !!sig && Math.abs(sig.width - 0.3) < 0.05;
      return {
        valid: ok,
        detail: sig
          ? `${after} págs. (entrada ${before}); firma en pág. 1 a ${Math.round(sig.x * 100)} % / ${Math.round(sig.y * 100)} % (esperado 25 % / 80 %), ancho ${Math.round(sig.width * 100)} % (esperado 30 %)${timed(SIGN, f)}${await lockNote(f, out!.bytes)}`
          : `${after} págs. (entrada ${before}); NO se encontró la firma en la posición pedida (imágenes nuevas: ${added.length})${timed(SIGN, f)}`,
      };
    },
  };
}

// ---------------------------------------------------------------- Fill PDF form

const FILL = "fill-pdf-form";
/** Label of the first field and the value to type, by fixture; the others have no form to fill. */
const FORMS: Record<string, { first: string; last?: string }> = {
  "form-sample.pdf": { first: "Nombre completo" },
  "big-form.pdf": { first: "campo0", last: "campo179" },
};

function fillCase(flatten: boolean): BrowserCase {
  const tool = flatten ? "fill-pdf-form-aplanado" : FILL;
  return {
    tool,
    path: "/es/rellenar-formulario-pdf",
    applies: (f) => !flatten || f.name in FORMS,
    async drive(page, f) {
      const start = performance.now();
      await pick(page, [f]);
      const spec = FORMS[f.name];
      // Files with no form are also driven: the page has to explain it, which `firstOf` returns as the alert.
      const field = page.getByLabel(spec?.first ?? "__sin-formulario__", { exact: true });
      const seen = await firstOfUnlocking(page, [field], OPEN_TIMEOUT);
      if ("error" in seen) return seen;
      note(tool, f).openMs = Math.round(performance.now() - start);
      await field.first().fill(NAME_VALUE);
      if (spec?.last) await page.getByLabel(spec.last, { exact: true }).fill("Valor-final-77");
      if (flatten) await page.getByLabel(/Aplanar/).check();
      return save(page, "Guardar PDF", tool, f);
    },
    async validate(f, [out]) {
      const spec = FORMS[f.name]!;
      const [before, after] = [await pageCount(reference(f)), await pageCount(out!.bytes)];
      const values = await fieldValues(out!.bytes);
      const text = (await pageText(out!.bytes, 1)) ?? "";
      const firstKey = f.name === "form-sample.pdf" ? "persona.nombre" : spec.first;
      const hasFirst = flatten ? text.includes(NAME_VALUE) : values[firstKey] === NAME_VALUE;
      const lastText = spec.last ? ((await pageText(out!.bytes, 30)) ?? "") : "";
      const hasLast = !spec.last || (flatten ? lastText.includes("Valor-final-77") : values[spec.last] === "Valor-final-77");
      const noFields = Object.keys(values).length === 0;
      const ok = before !== undefined && after === before && hasFirst && hasLast && (flatten ? noFields : true);
      const yn = (v: boolean) => (v ? "sí" : "NO");
      return {
        valid: ok,
        detail: `${after} págs. (entrada ${before}); primer campo: ${yn(hasFirst)}${spec.last ? `; último campo: ${yn(hasLast)}` : ""}${flatten ? `; sin campos: ${yn(noFields)}` : `; ${Object.keys(values).length} campos`}${timed(tool, f)}`,
      };
    },
  };
}

export const pdfEditarCases: BrowserCase[] = [editCase(), editPagesCase(), signCase(), fillCase(false), fillCase(true)];
