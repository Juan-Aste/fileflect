// A PDF with an open password inside the single-PDF tools: the password is
// asked for on the same screen, the file is decrypted in the browser (qpdf only
// then) and the tool's output is a normal, unencrypted PDF.
import type { Page } from "@playwright/test";
import { axeViolations } from "./axe";
import { encrypted } from "./encrypted";
import { expect, fileOf, fixturePath, inspectPdf, runTool, test, toolAlert, unzipEntries, waitForResult } from "./support";
import { tools, type ToolId } from "../../src/config/tools";
import { locales } from "../../src/i18n/routing";

const PASSWORD = "clave ñ 2026";
const toolPath = (id: ToolId, locale: (typeof locales)[number] = "es") => `/${locale}/${tools[id].slugs[locale]}`;

test.afterEach(({ serverCalls }) => {
  expect(serverCalls, "PDF tools must not call the server").toEqual([]);
});

/** Opens the tool with a locked copy of document.pdf and counts qpdf downloads. */
async function openLocked(page: Page, id: ToolId, locale: (typeof locales)[number] = "es", fixture = "document.pdf", more: string[] = []) {
  const qpdf: string[] = [];
  page.on("request", (r) => /qpdf/i.test(r.url()) && qpdf.push(r.url()));
  const path = await encrypted(fixture, PASSWORD, "owner-pass");
  await page.goto(toolPath(id, locale), { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').first().setInputFiles([path, ...more.map(fixturePath)]);
  return qpdf;
}

const passwordBox = (page: Page) => page.getByRole("textbox", { name: "Contraseña del PDF" });

async function unlock(page: Page, qpdf: string[]) {
  await expect(page.getByText(/Este PDF tiene contraseña de apertura\. Escríbela/)).toBeVisible({ timeout: 20_000 });
  expect(qpdf, "qpdf loads only once a password is given").toEqual([]);
  const open = page.getByRole("button", { name: "Abrir PDF" });
  await expect(open).toBeDisabled();

  await passwordBox(page).fill("incorrecta");
  await open.click();
  await expect(page.locator("main [role=alert]")).toContainText("La contraseña no es correcta para este PDF.");
  await expect(passwordBox(page)).toHaveAttribute("aria-invalid", "true");

  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(passwordBox(page)).toHaveAttribute("type", "text");
  await passwordBox(page).fill(PASSWORD);
  await open.click();
  await expect(passwordBox(page)).toHaveCount(0, { timeout: 30_000 });
}

/** Unencrypted (pdf-lib refuses encrypted files without ignoreEncryption) and readable by pdf.js. */
async function plainPdf(buf: Buffer) {
  expect(buf.toString("latin1")).not.toContain("/Encrypt");
  return inspectPdf(buf);
}

test.describe("locked PDF inside the tool", () => {
  test("Edit PDF: wrong password, then the right one, and the edited PDF has no password @xb", async ({ page }) => {
    const qpdf = await openLocked(page, "edit-pdf");
    await expect(page.getByTestId("edit-surface")).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await axeViolations(page)).toEqual([]);
    await page.emulateMedia({ colorScheme: "light" });
    await unlock(page, qpdf);

    const surface = page.getByTestId("edit-surface");
    await expect(surface).toHaveAttribute("aria-label", "Página 1, sin elementos agregados", { timeout: 20_000 });
    await page.getByRole("toolbar").getByRole("button", { name: "Texto", exact: true }).click();
    await surface.click();
    await page.getByRole("textbox", { name: "Texto" }).fill("Aprobado");
    await expect(surface).toHaveAttribute("aria-label", "Página 1, 1 elemento agregado");
    const out = fileOf(await runTool(page, "Guardar PDF"));
    expect(out.name).toBe("locked-document-edited.pdf");
    expect((await plainPdf(out.buf)).labels).toEqual(["1 of 3", "2 of 3", "3 of 3"]);
  });

  test("Split PDF: the decrypted file is split into unencrypted parts @xb", async ({ page }) => {
    const qpdf = await openLocked(page, "split-pdf");
    await unlock(page, qpdf);
    await expect(page.getByText("3 páginas")).toBeVisible();
    const out = fileOf(await runTool(page, "Dividir PDF"));
    const parts = await Promise.all(unzipEntries(out.buf).map((e) => plainPdf(e.data)));
    expect(parts.map((p) => p.labels)).toEqual([["1 of 3"], ["2 of 3"], ["3 of 3"]]);
  });

  test("Merge PDF: the locked file gets its own form, the merged PDF has no password @xb", async ({ page }) => {
    const qpdf = await openLocked(page, "merge-pdf", "es", "document.pdf", ["document-1page.pdf"]);
    await expect(page.getByText(/Este PDF tiene contraseña de apertura\. Escríbela/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("locked-document.pdf").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Unir PDF", exact: true })).toBeDisabled();
    expect(await axeViolations(page)).toEqual([]);
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await axeViolations(page)).toEqual([]);
    await page.emulateMedia({ colorScheme: "light" });
    await unlock(page, qpdf);
    const out = fileOf(await runTool(page, "Unir PDF"));
    expect((await plainPdf(out.buf)).labels).toEqual(["1 of 3", "2 of 3", "3 of 3", "1 of 1"]);
  });

  test("Watermark: the stamped PDF has no password @xb", async ({ page }) => {
    const qpdf = await openLocked(page, "pdf-watermark");
    await unlock(page, qpdf);
    const out = fileOf(await runTool(page, "Agregar marca de agua"));
    expect(out.name).toBe("locked-document-watermark.pdf");
    expect((await plainPdf(out.buf)).labels).toEqual(["1 of 3", "2 of 3", "3 of 3"]);
  });

  test("OCR PDF: a locked scan is opened and the searchable PDF has no password", async ({ page }) => {
    test.setTimeout(180_000);
    const qpdf = await openLocked(page, "ocr-pdf", "es", "scan-text.pdf");
    await unlock(page, qpdf);
    await page.locator("label").filter({ hasText: /^English$/ }).click();
    const out = fileOf(await page.getByRole("button", { name: "Reconocer texto", exact: true }).click().then(() => waitForResult(page, page.locator("main a[download]").first(), toolAlert(page), 150_000)));
    expect(out.name).toBe("locked-scan-text-ocr.pdf");
    expect((await plainPdf(out.buf)).pages).toBe(3);
  });

  test("the form in other tools too: PDF to text, Excel, PowerPoint, images, PDF/A, crop, page numbers", async ({ page }) => {
    const ids: ToolId[] = ["pdf-to-text", "pdf-to-excel", "pdf-to-powerpoint", "extract-pdf-images", "pdf-to-pdfa", "crop-pdf", "pdf-page-numbers"];
    for (const id of ids) {
      await openLocked(page, id);
      await expect(page.getByRole("textbox", { name: "Contraseña del PDF" }), id).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("button", { name: "Abrir PDF" }), id).toBeDisabled();
    }
  });

  test("the password form in the 5 languages, in the other single-PDF tools too", async ({ page }) => {
    const copy = {
      es: ["Contraseña del PDF", "Abrir PDF", "Quitar contraseña de PDF"],
      en: ["PDF password", "Open PDF", "Unlock PDF"],
      pt: ["Senha do PDF", "Abrir PDF", "Desbloquear PDF"],
      fr: ["Mot de passe du PDF", "Ouvrir le PDF", "Déverrouiller un PDF"],
      zh: ["PDF 密码", "打开 PDF", "PDF 解密"],
    } as const;
    const ids: ToolId[] = ["compress-pdf", "sign-pdf", "fill-pdf-form", "rotate-pdf", "split-pdf"];
    for (const [i, locale] of locales.entries()) {
      await openLocked(page, ids[i % ids.length]!, locale);
      const [label, action, alternative] = copy[locale];
      await expect(page.getByRole("textbox", { name: label })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("button", { name: action })).toBeDisabled();
      await expect(page.locator("form").filter({ hasText: alternative })).toBeVisible();
    }
  });
});
