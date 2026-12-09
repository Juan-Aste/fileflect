import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { applyEdits, type EditItem } from "./edit";
import { organizePdf } from "./ops";
import {
  deletedEditedPages,
  identityLayout,
  isIdentityLayout,
  itemsInLayout,
  movePage,
  positionOf,
  removePage,
  rotatePage,
} from "./page-layout";

const text = (page: number, value: string): EditItem => ({ kind: "text", page, x: 60, y: 100, text: value, font: "helvetica", size: 18, color: [0, 0, 0] });

describe("page layout", () => {
  it("moves, rotates and removes pages by position", () => {
    let layout = identityLayout(3);
    expect(isIdentityLayout(layout, 3)).toBe(true);
    layout = movePage(layout, 0, 2);
    expect(layout.map((s) => s.index)).toEqual([1, 2, 0]);
    expect(movePage(layout, 0, -1)).toEqual(layout);
    expect(movePage(layout, 2, 3)).toEqual(layout);
    layout = rotatePage(layout, 1);
    layout = rotatePage(rotatePage(rotatePage(rotatePage(layout, 0), 0), 0), 0);
    expect(layout.map((s) => s.rotation)).toEqual([0, 90, 0]);
    expect(isIdentityLayout(layout, 3)).toBe(false);
    layout = removePage(layout, 0);
    expect(layout).toEqual([
      { index: 2, rotation: 90 },
      { index: 0, rotation: 0 },
    ]);
    expect(positionOf(layout, 0)).toBe(1);
    expect(positionOf(layout, 1)).toBe(-1);
    // The last page is never removed.
    expect(removePage(removePage(layout, 0), 0)).toEqual([{ index: 0, rotation: 0 }]);
  });

  it("keeps edits on their source page and drops those of deleted pages", () => {
    const items = [text(0, "a"), text(1, "b"), text(1, "c"), text(2, "d")];
    const layout = removePage(rotatePage(movePage(identityLayout(3), 2, 0), 0), 2);
    expect(layout).toEqual([
      { index: 2, rotation: 90 },
      { index: 0, rotation: 0 },
    ]);
    expect(itemsInLayout(items, layout)).toEqual([items[0], items[3]]);
    expect(deletedEditedPages(items, layout)).toEqual([1]);
    expect(deletedEditedPages(items, identityLayout(3))).toEqual([]);
  });

  it("edits applied before the layout end up on their page, turned with it", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (const n of [1, 2, 3]) doc.addPage([595, 842]).drawText(`Source ${n}`, { x: 50, y: 50, size: 12, font });
    const items = [text(0, "Edit on one"), text(1, "Edit on two"), text(2, "Edit on three")];
    // Page 3 first and turned, then page 1; page 2 deleted.
    const layout = removePage(rotatePage(movePage(identityLayout(3), 2, 0), 0), 2);
    const out = await organizePdf(await applyEdits(await doc.save(), itemsInLayout(items, layout)), layout);

    const result = await PDFDocument.load(out);
    expect(result.getPageCount()).toBe(2);
    expect(result.getPages().map((p) => p.getRotation().angle)).toEqual([90, 0]);
    const path = join(mkdtempSync(join(tmpdir(), "page-layout-")), "out.pdf");
    writeFileSync(path, out);
    const page = (n: number) => execFileSync("pdftotext", ["-f", String(n), "-l", String(n), path, "-"], { encoding: "utf8" });
    expect(page(1)).toContain("Source 3");
    expect(page(1)).toContain("Edit on three");
    expect(page(2)).toContain("Source 1");
    expect(page(2)).toContain("Edit on one");
    expect(page(1) + page(2)).not.toContain("two");
  });
});
