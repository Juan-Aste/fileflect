import { zlibSync } from "fflate";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { compressPdf, dedupeImages, unPngPredictor, unTiffPredictor, type Recompressor, type SourceImage } from "./compress";

async function pdfWithImages() {
  const doc = await PDFDocument.create();
  const noisy = (w: number, h: number) =>
    sharp(Buffer.from(Array.from({ length: w * h * 3 }, () => Math.floor(Math.random() * 256))), {
      raw: { width: w, height: h, channels: 3 },
    });
  const jpg = await doc.embedJpg(await noisy(400, 300).jpeg({ quality: 95 }).toBuffer());
  const png = await doc.embedPng(await noisy(200, 100).png().toBuffer());
  const page = doc.addPage([600, 400]);
  page.drawImage(jpg, { x: 0, y: 0, width: 400, height: 300 });
  page.drawImage(png, { x: 400, y: 0, width: 200, height: 100 });
  return doc.save();
}

function images(bytes: Uint8Array) {
  return PDFDocument.load(bytes).then((doc) =>
    doc.context
      .enumerateIndirectObjects()
      .map(([, o]) => o)
      .filter((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype"))?.toString() === "/Image")
      .map((s) => ({ filter: s.dict.get(PDFName.of("Filter"))?.toString(), width: s.dict.get(PDFName.of("Width"))?.toString() })),
  );
}

// Pretends to re-encode into a tiny JPEG at half size.
const fake: Recompressor = async (image) => {
  const width = image.kind === "raw" ? image.width / 2 : 100;
  return { bytes: new Uint8Array(64).fill(1), width, height: 10 };
};

describe("compressPdf", () => {
  it("re-encodes JPEG and raw RGB images as smaller JPEGs", async () => {
    const seen: SourceImage["kind"][] = [];
    const recompress: Recompressor = async (image, settings) => {
      seen.push(image.kind);
      return fake(image, settings);
    };
    const input = await pdfWithImages();
    const { bytes, imagesRecompressed } = await compressPdf(input, "recommended", recompress);
    expect(imagesRecompressed).toBe(2);
    expect(seen.sort()).toEqual(["jpeg", "raw"]);
    expect(bytes.length).toBeLessThan(input.length / 2);
    const out = await images(bytes);
    expect(out.filter((i) => i.filter === "/DCTDecode")).toHaveLength(2);
    expect(out.map((i) => i.width)).toContain("100");
  });

  it("keeps the original when nothing gets smaller", async () => {
    const input = await pdfWithImages();
    const { bytes, imagesRecompressed } = await compressPdf(input, "low", async () => null);
    expect(imagesRecompressed).toBe(0);
    expect(bytes.length).toBeLessThanOrEqual(input.length);
  });

  it("survives a recompressor that throws", async () => {
    const input = await pdfWithImages();
    const { imagesRecompressed } = await compressPdf(input, "strong", async () => {
      throw new Error("boom");
    });
    expect(imagesRecompressed).toBe(0);
  });
});

/** Deterministic photo-like pixels: smooth gradients plus a little noise. */
function pixels(width: number, height: number, comps: number) {
  const data = new Uint8Array(width * height * comps);
  let seed = 7;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const p = Math.floor(i / comps);
    data[i] = ((p % width) * 3 + Math.floor(p / width) * 2 + (i % comps) * 40 + (seed % 9)) & 255;
  }
  return data;
}

/** PNG-filters `data` row by row, using filter `y % 5` on row y (None, Sub, Up, Average, Paeth). */
function pngFilter(data: Uint8Array, rowBytes: number, bpp: number, tags = (y: number) => y % 5) {
  const rows = data.length / rowBytes;
  const out = new Uint8Array((rowBytes + 1) * rows);
  for (let y = 0; y < rows; y++) {
    const tag = tags(y);
    out[y * (rowBytes + 1)] = tag;
    for (let x = 0; x < rowBytes; x++) {
      const i = y * rowBytes + x;
      const a = x >= bpp ? data[i - bpp]! : 0;
      const b = y ? data[i - rowBytes]! : 0;
      const c = y && x >= bpp ? data[i - rowBytes - bpp]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const pred = [0, a, b, (a + b) >> 1, paeth][tag]!;
      out[y * (rowBytes + 1) + 1 + x] = (data[i]! - pred) & 255;
    }
  }
  return out;
}

function tiffFilter(data: Uint8Array, rowBytes: number, bpp: number) {
  const out = data.slice();
  for (let i = 0; i < data.length; i++) if (i % rowBytes >= bpp) out[i] = (data[i]! - data[i - bpp]!) & 255;
  return out;
}

/** A one-page PDF with a single hand-written Flate image (`parms` as given, `indirect` registers them apart). */
async function flatePdf(stored: Uint8Array, width: number, height: number, gray: boolean, parms: unknown, indirect = false) {
  const doc = await PDFDocument.create();
  const entries: Record<string, unknown> = { Type: "XObject", Subtype: "Image", Width: width, Height: height, BitsPerComponent: 8 };
  entries.ColorSpace = gray ? "DeviceGray" : "DeviceRGB";
  entries.Filter = "FlateDecode";
  const dict = doc.context.obj(entries as never) as unknown as PDFDict;
  if (parms !== undefined) {
    const value = doc.context.obj(parms as never);
    dict.set(PDFName.of("DecodeParms"), indirect ? doc.context.register(value) : value);
  }
  dict.set(PDFName.of("SMask"), doc.context.obj([]));
  const ref = doc.context.register(PDFRawStream.of(dict, zlibSync(stored)));
  const page = doc.addPage([width, height]);
  page.node.setXObject(PDFName.of("Im0"), ref);
  page.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream(`q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q`)));
  return doc.save();
}

function recorder() {
  const seen: SourceImage[] = [];
  const recompress: Recompressor = async (image, settings) => {
    seen.push(image);
    return fake(image, settings);
  };
  return { seen, recompress };
}

describe("unPngPredictor", () => {
  it("undoes all five PNG filters", () => {
    const data = pixels(13, 10, 3);
    expect(unPngPredictor(pngFilter(data, 39, 3), 39, 3, 10)).toEqual(data);
  });

  it("matches the rows sharp writes into a real PNG", async () => {
    const [width, height] = [37, 23];
    const data = pixels(width, height, 3);
    const png = await sharp(Buffer.from(data), { raw: { width, height, channels: 3 } }).png({ adaptiveFiltering: true, compressionLevel: 9 }).toBuffer();
    // Concatenate the IDAT chunks and inflate: that is exactly a Flate + PNG predictor stream.
    const idat: Uint8Array[] = [];
    for (let at = 8; at < png.length; ) {
      const len = png.readUInt32BE(at);
      if (png.toString("latin1", at + 4, at + 8) === "IDAT") idat.push(png.subarray(at + 8, at + 8 + len));
      at += 12 + len;
    }
    const { unzlibSync } = await import("fflate");
    const filtered = unzlibSync(Buffer.concat(idat));
    expect(unPngPredictor(filtered, width * 3, 3, height)).toEqual(data);
  });

  it("rejects truncated, oversized and unknown-tag data", () => {
    const filtered = pngFilter(pixels(8, 4, 1), 8, 1);
    expect(unPngPredictor(filtered.subarray(0, filtered.length - 1), 8, 1, 4)).toBeNull();
    expect(unPngPredictor(new Uint8Array(filtered.length + 9), 8, 1, 4)).toBeNull();
    const bad = filtered.slice();
    bad[9] = 5;
    expect(unPngPredictor(bad, 8, 1, 4)).toBeNull();
  });

  it("undoes the TIFF predictor", () => {
    const data = pixels(9, 5, 3);
    expect(unTiffPredictor(tiffFilter(data, 27, 3), 27, 3, 5)).toEqual(data);
    expect(unTiffPredictor(data.subarray(1), 27, 3, 5)).toBeNull();
  });
});

describe("compressPdf with Flate predictors", () => {
  const cases = [
    { label: "RGB, direct parms", gray: false, wrap: (p: object) => p, indirect: false },
    { label: "gray, indirect parms", gray: true, wrap: (p: object) => p, indirect: true },
    { label: "RGB, parms in a one-element array", gray: false, wrap: (p: object) => [p], indirect: false },
  ];
  for (const { label, gray, wrap, indirect } of cases) {
    it(`hands the recompressor the original pixels (PNG predictor, ${label})`, async () => {
      const [width, height, comps] = [60, 40, gray ? 1 : 3];
      const data = pixels(width, height, comps);
      const parms = wrap({ Predictor: 15, Colors: comps, BitsPerComponent: 8, Columns: width });
      const input = await flatePdf(pngFilter(data, width * comps, comps), width, height, gray, parms, indirect);
      const { seen, recompress } = recorder();
      const { bytes, imagesRecompressed } = await compressPdf(input, "recommended", recompress);
      expect(seen).toEqual([{ kind: "raw", data, width, height, gray }]);
      expect(imagesRecompressed).toBe(1);
      expect(bytes.length).toBeLessThan(input.length);
      const out = await PDFDocument.load(bytes);
      const image = out.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.has(PDFName.of("Subtype")));
      expect(image?.dict.get(PDFName.of("Filter"))?.toString()).toBe("/DCTDecode");
      expect(image?.dict.has(PDFName.of("DecodeParms"))).toBe(false);
      expect(image?.dict.has(PDFName.of("SMask"))).toBe(true);
    });
  }

  it("handles the TIFF predictor and explicit Predictor 1", async () => {
    const [width, height] = [50, 30];
    const data = pixels(width, height, 3);
    for (const [stored, parms] of [
      [tiffFilter(data, width * 3, 3), { Predictor: 2, Colors: 3, Columns: width }],
      [data, { Predictor: 1 }],
      [data, null],
    ] as const) {
      const { seen, recompress } = recorder();
      await compressPdf(await flatePdf(stored, width, height, false, parms), "recommended", recompress);
      expect(seen).toEqual([{ kind: "raw", data, width, height, gray: false }]);
    }
  });

  it("leaves images with inconsistent or unsupported parms alone", async () => {
    const [width, height] = [40, 20];
    const data = pixels(width, height, 3);
    const filtered = pngFilter(data, width * 3, 3);
    const bad = [
      { stored: filtered, parms: { Predictor: 15, Colors: 3, Columns: width + 1 } }, // wrong Columns
      { stored: filtered, parms: { Predictor: 15, Columns: width } }, // Colors defaults to 1
      { stored: filtered, parms: { Predictor: 15, Colors: 3, BitsPerComponent: 16, Columns: width } },
      { stored: filtered.subarray(0, filtered.length - 7), parms: { Predictor: 15, Colors: 3, Columns: width } }, // truncated
      { stored: filtered, parms: { Predictor: 7, Colors: 3, Columns: width } },
      { stored: filtered, parms: [{ Predictor: 15, Colors: 3, Columns: width }, null] },
    ];
    for (const { stored, parms } of bad) {
      const { seen, recompress } = recorder();
      const input = await flatePdf(stored, width, height, false, parms);
      const { bytes, imagesRecompressed } = await compressPdf(input, "recommended", recompress);
      expect(seen).toEqual([]);
      expect(imagesRecompressed).toBe(0);
      expect(bytes.length).toBeLessThanOrEqual(input.length);
    }
  });

  it("never returns something bigger when the recompressor gains nothing", async () => {
    const [width, height] = [60, 40];
    const parms = { Predictor: 15, Colors: 3, Columns: width };
    const input = await flatePdf(pngFilter(pixels(width, height, 3), width * 3, 3), width, height, false, parms);
    const big: Recompressor = async (image) => ({ bytes: new Uint8Array(input.length * 2), width: image.kind === "raw" ? image.width : 1, height });
    const { bytes, imagesRecompressed } = await compressPdf(input, "strong", big);
    expect(imagesRecompressed).toBe(0);
    expect(bytes.length).toBeLessThanOrEqual(input.length);
  });
});

describe("duplicate images", () => {
  async function merged(times: number) {
    const src = await pdfWithImages();
    const out = await PDFDocument.create();
    for (let i = 0; i < times; i++) {
      const doc = await PDFDocument.load(src);
      for (const page of await out.copyPages(doc, doc.getPageIndices())) out.addPage(page);
    }
    return out.save();
  }

  it("keeps a single copy of identical images and every page still points to one", async () => {
    const input = await merged(10);
    expect((await images(input)).length).toBe(20);
    const doc = await PDFDocument.load(input);
    expect(dedupeImages(doc)).toBe(18);
    const out = await PDFDocument.load(await doc.save({ useObjectStreams: true }));
    expect(out.getPageCount()).toBe(10);
    expect((await images(await out.save())).length).toBe(2);
    for (const page of out.getPages()) {
      const xobjects = page.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
      expect(xobjects.keys().length).toBe(2);
      for (const key of xobjects.keys()) expect(xobjects.lookup(key)).toBeInstanceOf(PDFRawStream);
    }
  });

  it("makes the merged file much smaller and never bigger than the input", async () => {
    const input = await merged(10);
    const { bytes } = await compressPdf(input, "recommended", async () => null);
    expect(bytes.length).toBeLessThan(input.length * 0.3);
    expect((await images(bytes)).length).toBe(2);
  });

  it("does not merge images that only look alike", async () => {
    const doc = await PDFDocument.load(await pdfWithImages());
    const [a] = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype"))?.toString() === "/Image");
    const copy = PDFRawStream.of(a![1] instanceof PDFRawStream ? a![1].dict.clone(doc.context) : (undefined as never), new Uint8Array((a![1] as PDFRawStream).contents).map((v, i) => (i === 10 ? v ^ 1 : v)));
    doc.context.register(copy);
    expect(dedupeImages(doc)).toBe(0);
  });

  it("merges soft masks first so the images that use them can merge too", async () => {
    const doc = await PDFDocument.create();
    const px = await sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.5 } } }).png().toBuffer();
    const img = await doc.embedPng(px);
    doc.addPage([100, 100]).drawImage(img, { x: 0, y: 0, width: 50, height: 50 });
    const dup = await doc.embedPng(px);
    doc.addPage([100, 100]).drawImage(dup, { x: 0, y: 0, width: 50, height: 50 });
    expect((await images(await doc.save())).length).toBe(4);
    expect(dedupeImages(doc)).toBe(2);
    expect((await images(await doc.save())).length).toBe(2);
  });
});
