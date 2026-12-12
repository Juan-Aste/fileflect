// PDF to PowerPoint: the deck is unzipped and opened by LibreOffice (an
// independent reader), which must find one slide per page.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { expect, fileOf, openWithFiles, runTool, test } from "./support";

test.afterEach(({ serverCalls }) => {
  expect(serverCalls, "PDF to PowerPoint must not call the server").toEqual([]);
});

const soffice = ["soffice", "libreoffice"].find((bin) => spawnSync(bin, ["--version"]).status === 0);

test.describe("tool: pdf-to-powerpoint", () => {
  test("long PDFs show an estimated size before converting; short ones do not", async ({ page }) => {
    await openWithFiles(page, "/es/pdf-a-powerpoint", ["document.pdf"]);
    await expect(page.getByAltText("Primera página de document.pdf")).toBeVisible();
    await expect(page.getByText(/Los archivos finales pueden pesar/)).toHaveCount(0);

    const doc = await PDFDocument.create();
    for (let i = 0; i < 60; i++) doc.addPage([595, 842]).drawText(`Page ${i + 1}`, { x: 50, y: 700 });
    const buffer = Buffer.from(await doc.save());
    await page.locator('input[type="file"]').first().setInputFiles({ name: "long.pdf", mimeType: "application/pdf", buffer });
    const warning = page.getByRole("status").filter({ hasText: "Son 63 páginas en total" });
    await expect(warning).toBeVisible();
    await expect(warning).toContainText("1 MB");
    await expect(warning).toContainText("38 MB");
    // The pages of all picked files add up; high quality weighs more (about 2x).
    await page.getByText("Alta (220 ppp, archivo más pesado)").click();
    await expect(warning).toContainText("81 MB");
  });

  test("one picture slide per page, the size of the page @xb", async ({ page }) => {
    await openWithFiles(page, "/es/pdf-a-powerpoint", ["document.pdf"]);
    await expect(page.getByText("el texto no se puede editar")).toBeVisible();
    await expect(page.getByAltText("Primera página de document.pdf")).toBeVisible();
    const out = fileOf(await runTool(page, "Convertir a PowerPoint"));
    expect(out.name).toBe("document.pptx");
    // The slides that were generated are shown before the download.
    for (const n of [1, 2, 3]) await expect(page.getByRole("img", { name: `Página ${n}`, exact: true })).toBeVisible();
    const files = unzipSync(new Uint8Array(out.buf));
    const slides = Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slides).toHaveLength(3);
    // document.pdf is A4: 595×842 pt.
    expect(strFromU8(files["ppt/presentation.xml"]!)).toContain('<p:sldSz cx="7556500" cy="10693400"/>');
    // Text pages go as palette PNGs (phase 22.9): small, but a real picture each.
    for (let i = 1; i <= 3; i++) {
      const png = files[`ppt/media/image${i}.png`]!;
      expect(png.length).toBeGreaterThan(2000);
      expect(png[25], "palette PNG").toBe(3);
    }
    expect(strFromU8(files["[Content_Types].xml"]!)).toContain('<Default Extension="png" ContentType="image/png"/>');

    if (!soffice) return;
    const dir = mkdtempSync(join(tmpdir(), "pptx-e2e-"));
    writeFileSync(join(dir, "deck.pptx"), out.buf);
    execFileSync(soffice, [`-env:UserInstallation=file://${dir}/lo`, "--headless", "--convert-to", "pdf", "--outdir", dir, join(dir, "deck.pptx")], { stdio: "ignore", timeout: 120_000 });
    expect(execFileSync("pdfinfo", [join(dir, "deck.pdf")], { encoding: "utf8" })).toMatch(/Pages:\s+3/);
  });
});
