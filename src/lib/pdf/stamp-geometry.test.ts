import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  HELVETICA_BOX_HEIGHT,
  helveticaEncodable,
  pageNumberFontSize,
  pageNumberOf,
  pageNumberPlacement,
  watermarkFontSize,
  watermarkPlacements,
  type Placement,
  type StampPosition,
  type WatermarkLayout,
} from "./stamp-geometry";
import { addPageNumbers, addWatermark } from "./stamp";

/** A portrait page, one rotated 90° and a landscape page rotated 270°. */
async function mixedDoc() {
  const doc = await PDFDocument.create();
  doc.addPage([400, 600]);
  doc.addPage([400, 600]).setRotation(degrees(90));
  doc.addPage([600, 400]).setRotation(degrees(270));
  return doc.save();
}
const visualSizes = [
  { width: 400, height: 600 },
  { width: 600, height: 400 },
  { width: 400, height: 600 },
];

/** Text origins as the reader sees them (origin bottom-left), per page, from pdf.js. */
async function origins(bytes: Uint8Array, match: (str: string) => boolean) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const pages: { x: number; y: number }[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const items = (await page.getTextContent()).items as { str: string; transform: number[] }[];
    pages.push(
      items
        .filter((it) => match(it.str))
        .map((it) => {
          const [x, y] = viewport.convertToViewportPoint(it.transform[4]!, it.transform[5]!) as [number, number];
          return { x, y: viewport.height - y };
        }),
    );
  }
  return pages;
}

/** Bottom-left corner of a box centered on the placement, turned with it: where the text starts. */
function origin({ cx, cy, angle }: Placement, width: number, height: number) {
  const a = (angle * Math.PI) / 180;
  return {
    x: cx - ((width / 2) * Math.cos(a) - (height / 2) * Math.sin(a)),
    y: cy - ((width / 2) * Math.sin(a) + (height / 2) * Math.cos(a)),
  };
}

async function helvetica(bold: boolean) {
  return (await PDFDocument.create()).embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
}

describe("text boxes", () => {
  it("uses the box height pdf-lib gives Helvetica and Helvetica-Bold", async () => {
    for (const bold of [false, true]) {
      const font = await helvetica(bold);
      expect(font.heightAtSize(20, { descender: false }) * 0.72).toBeCloseTo(20 * HELVETICA_BOX_HEIGHT, 6);
    }
  });

  it("knows which text the standard fonts encode, like pdf-lib", async () => {
    const font = await helvetica(true);
    const encodes = (text: string) => {
      try {
        font.encodeText(text);
        return true;
      } catch {
        return false;
      }
    };
    const samples = ["CONFIDENCIAL", "Página 1 de 9", "Ñandú — «€» ™", "第 1 页", "Draft 🔒", "Ελληνικά", "Œuvre ŸŽ", "tab\there"];
    for (let code = 0x20; code <= 0x17f; code++) samples.push(String.fromCodePoint(code));
    for (const text of samples) expect(helveticaEncodable(text), JSON.stringify(text)).toBe(encodes(text));
  });
});

describe("page numbers", () => {
  it("numbers from the start, skipping the cover when asked", () => {
    expect(pageNumberOf(0, 3, { start: 1, skipFirst: false })).toEqual({ n: 1, total: 3 });
    expect(pageNumberOf(0, 3, { start: 5, skipFirst: true })).toBeNull();
    expect(pageNumberOf(1, 3, { start: 5, skipFirst: true })).toEqual({ n: 5, total: 6 });
  });

  it.each(["bottom-center", "bottom-right", "bottom-left", "top-center", "top-right", "top-left"] as StampPosition[])(
    "matches where addPageNumbers draws %s",
    async (position) => {
      const font = await helvetica(false);
      const size = pageNumberFontSize("large");
      const out = await addPageNumbers(await mixedDoc(), { position, template: "{n}", start: 7, skipFirst: false, size: "large" });
      const drawn = (await origins(out, (str) => /^\d+$/.test(str))).map((p) => p[0]!);
      for (const [i, page] of visualSizes.entries()) {
        const width = font.widthOfTextAtSize(String(7 + i), size);
        const height = size * HELVETICA_BOX_HEIGHT;
        const expected = origin(pageNumberPlacement(page, position, width, height), width, height);
        expect(drawn[i]!.x, `page ${i + 1}`).toBeCloseTo(expected.x, 1);
        expect(drawn[i]!.y, `page ${i + 1}`).toBeCloseTo(expected.y, 1);
      }
    },
  );
});

describe("watermark", () => {
  const text = "CONFIDENCIAL";

  it.each(["diagonal", "horizontal", "tiled"] as WatermarkLayout[])("matches where addWatermark draws a %s mark", async (layout) => {
    const font = await helvetica(true);
    const out = await addWatermark(await mixedDoc(), { text, layout, size: "medium", opacity: 0.3, color: [0, 0, 0] });
    const drawn = await origins(out, (str) => str === text);
    const unitWidth = font.widthOfTextAtSize(text, 10);
    for (const [i, page] of visualSizes.entries()) {
      const size = watermarkFontSize(page, layout, "medium", unitWidth);
      const width = font.widthOfTextAtSize(text, size);
      const height = size * HELVETICA_BOX_HEIGHT;
      const expected = watermarkPlacements(page, layout, size, width, height)!.map((p) => origin(p, width, height));
      if (layout !== "tiled") expect(drawn[i]!.length, `page ${i + 1}`).toBe(1);
      // pdf.js leaves out tiles that fall mostly off the page: each one it finds is a planned tile.
      expect(drawn[i]!.length, `page ${i + 1}`).toBeGreaterThan(0);
      expect(drawn[i]!.length).toBeLessThanOrEqual(expected.length);
      for (const at of drawn[i]!) {
        expect(Math.min(...expected.map((e) => Math.hypot(e.x - at.x, e.y - at.y))), `page ${i + 1}`).toBeLessThan(0.1);
      }
    }
  });

  it("keeps tiles bounded and refuses absurd tilings", () => {
    const page = { width: 595, height: 842 };
    const tiles = watermarkPlacements(page, "tiled", 20, 100, 10)!;
    expect(tiles.length).toBeGreaterThan(10);
    expect(tiles.length).toBeLessThanOrEqual(400);
    expect(watermarkPlacements({ width: 14400, height: 14400 }, "tiled", 0.5, 1, 0.3)).toBeNull();
    // A long text never gets taller than 40% of the short side.
    expect(watermarkFontSize(page, "diagonal", "large", 1)).toBeCloseTo(595 * 0.4);
  });
});
