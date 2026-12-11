import { describe, expect, it } from "vitest";
import { makePdf, pageWidths as widths } from "../../../tests/helpers/pdf";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFRawStream, PDFStream } from "pdf-lib";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compressPdf } from "./compress";
import { imagesToPdf, mergePdfs, organizePdf, pageCount, rotatePdf, splitPdf } from "./ops";

describe("mergePdfs", () => {
  it("concatenates pages in file order", async () => {
    const merged = await mergePdfs([await makePdf([100, 200]), await makePdf([300])]);
    expect(await widths(merged)).toEqual([100, 200, 300]);
    expect(await pageCount(merged)).toBe(3);
  });

  it("reports progress per file", async () => {
    const progress: number[] = [];
    await mergePdfs([await makePdf([100]), await makePdf([200])], (p) => progress.push(p));
    expect(progress).toEqual([0.5, 1]);
  });

  it("rejects invalid input", async () => {
    await expect(mergePdfs([new TextEncoder().encode("not a pdf")])).rejects.toThrow();
  });
});

describe("splitPdf", () => {
  it("creates one document per group, keeping page order", async () => {
    const [a, b] = await splitPdf(await makePdf([100, 200, 300, 400]), [[0, 1], [3]]);
    expect(await widths(a)).toEqual([100, 200]);
    expect(await widths(b)).toEqual([400]);
  });

  it("can reorder pages within a group", async () => {
    const [out] = await splitPdf(await makePdf([100, 200, 300]), [[2, 0]]);
    expect(await widths(out)).toEqual([300, 100]);
  });
});

describe("rotatePdf", () => {
  const angles = async (bytes: Uint8Array) =>
    (await PDFDocument.load(bytes)).getPages().map((p) => p.getRotation().angle);

  it("rotates every page by default", async () => {
    expect(await angles(await rotatePdf(await makePdf([100, 200]), 90))).toEqual([90, 90]);
  });

  it("adds to the existing rotation and wraps at 360", async () => {
    const once = await rotatePdf(await makePdf([100, 200]), 270, [1]);
    expect(await angles(once)).toEqual([0, 270]);
    expect(await angles(await rotatePdf(once, 180, [1]))).toEqual([0, 90]);
  });
});

describe("organizePdf", () => {
  it("reorders, rotates and drops pages", async () => {
    const out = await organizePdf(await makePdf([100, 200, 300]), [
      { index: 2, rotation: 90 },
      { index: 0, rotation: 0 },
    ]);
    expect(await widths(out)).toEqual([300, 100]);
    const doc = await PDFDocument.load(out);
    expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([90, 0]);
  });

  it("refuses to produce an empty PDF", async () => {
    await expect(organizePdf(await makePdf([100]), [])).rejects.toThrow();
  });
});

describe("imagesToPdf", () => {
  const image = async (width: number, height: number, type: "jpg" | "png") => {
    const img = sharp({ create: { width, height, channels: 3, background: "#3366cc" } });
    const bytes = new Uint8Array(await (type === "jpg" ? img.jpeg() : img.png()).toBuffer());
    return { bytes, type };
  };
  const sizes = async (bytes: Uint8Array) =>
    (await PDFDocument.load(bytes)).getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]);

  it("makes one page per image sized to the image", async () => {
    const pdf = await imagesToPdf([await image(400, 300, "jpg"), await image(100, 200, "png")]);
    expect(await sizes(pdf)).toEqual([[400, 300], [100, 200]]);
  });

  it("uses A4 in the orientation of each image", async () => {
    const pdf = await imagesToPdf([await image(400, 300, "jpg"), await image(300, 400, "jpg")], { pageSize: "a4", margin: 20 });
    expect(await sizes(pdf)).toEqual([[842, 595], [595, 842]]);
  });

  it("turns an image on its page: swaps the page size and keeps the margin", async () => {
    const pdf = await imagesToPdf(
      [{ ...(await image(400, 300, "jpg")), rotation: 90 }, { ...(await image(400, 300, "png")), rotation: 180 }, { ...(await image(400, 300, "png")), rotation: 270 }],
      { margin: 10 },
    );
    expect(await sizes(pdf)).toEqual([[320, 420], [420, 320], [320, 420]]);
  });

  it("picks the A4 orientation from the turned image", async () => {
    const pdf = await imagesToPdf([{ ...(await image(400, 300, "jpg")), rotation: 90 }, { ...(await image(400, 300, "jpg")), rotation: 0 }], { pageSize: "a4", margin: 20 });
    expect(await sizes(pdf)).toEqual([[595, 842], [842, 595]]);
  });

  it("draws the image turned clockwise, inside the page", async () => {
    // pdf-lib turns counter-clockwise: the content stream holds "cos sin -sin cos x y cm" for the opposite angle.
    const matrices = async (rotation: 0 | 90 | 180 | 270) => {
      const doc = await PDFDocument.load(await imagesToPdf([{ ...(await image(400, 200, "png")), rotation }], { margin: 10 }));
      const { Contents } = doc.getPage(0).node.normalizedEntries();
      // pdf-lib splits the page content into several streams.
      const stream = Array.from({ length: Contents!.size() }, (_, i) =>
        inflateSync((Contents!.lookup(i, PDFStream) as PDFRawStream).getContents()).toString("latin1"),
      ).join("\n");
      return [...stream.matchAll(/(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) cm/g)].slice(0, 3).map((m) => m.slice(1).map((v) => Math.round(+v) || 0)); // translate, rotate, scale
    };
    // The page is 420×220 with a 10 margin; the 400×200 image is drawn 400×200 when upright.
    expect(await matrices(0)).toEqual([[1, 0, 0, 1, 10, 10], [1, 0, 0, 1, 0, 0], [400, 0, 0, 200, 0, 0]]);
    // 90° clockwise: the page becomes 220×420 and the top of the image ends up on the right.
    expect(await matrices(90)).toEqual([[1, 0, 0, 1, 10, 410], [0, -1, 1, 0, 0, 0], [400, 0, 0, 200, 0, 0]]);
    expect(await matrices(180)).toEqual([[1, 0, 0, 1, 410, 210], [-1, 0, 0, -1, 0, 0], [400, 0, 0, 200, 0, 0]]);
    expect(await matrices(270)).toEqual([[1, 0, 0, 1, 210, 10], [0, 1, -1, 0, 0, 0], [400, 0, 0, 200, 0, 0]]);
  });

  it("adds margins around fitted pages", async () => {
    const pdf = await imagesToPdf([await image(100, 100, "png")], { margin: 10 });
    expect(await sizes(pdf)).toEqual([[120, 120]]);
  });
});

describe("damaged PDFs", () => {
  const broken = ["corrupt/truncated.pdf", "corrupt/garbage.pdf"].map((name) => new Uint8Array(readFileSync(join(__dirname, "../../../tests/fixtures", name))));
  const code = (work: () => Promise<unknown>) => work().then(() => null, (error: { code?: string }) => error.code ?? error);

  it("say fileDamaged, not the library's own message", async () => {
    for (const bytes of broken) {
      expect(await code(() => pageCount(bytes))).toBe("fileDamaged");
      expect(await code(() => mergePdfs([bytes, bytes]))).toBe("fileDamaged");
      expect(await code(() => splitPdf(bytes, [[0]]))).toBe("fileDamaged");
      expect(await code(() => rotatePdf(bytes, 90))).toBe("fileDamaged");
      expect(await code(() => compressPdf(bytes, "recommended", async () => null))).toBe("fileDamaged");
      expect(await code(() => organizePdf(bytes, [{ source: 0 }] as never))).toBe("fileDamaged");
    }
  });
});
