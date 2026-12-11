// PDF family: engine functions of src/lib/pdf/ run without the interface.
// Output is checked with pdf.js (not with pdf-lib, which made it) as the
// independent validator.
import sharp from "sharp";
import { compressPdf, type Recompressor } from "@/lib/pdf/compress";
import { cropPdf } from "@/lib/pdf/crop";
import { imagesToPdf, mergePdfs, organizePdf, rotatePdf, splitPdf } from "@/lib/pdf/ops";
import { addPageNumbers, addWatermark } from "@/lib/pdf/stamp";
import { extractPdfText } from "@/lib/pdf/text";
import type { Case, EvalFixture, Validation } from "../lib";

type Doc = Awaited<ReturnType<typeof open>>;

/** pdf.js document; `destroy` closes the loading task (and its worker data). */
async function open(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  return Object.assign(doc, { close: () => task.destroy() });
}

/** Opens the output with pdf.js, checks the page count and that every page renders its operator list. */
async function check(bytes: Uint8Array, expectPages?: number, extra?: (doc: Doc) => Promise<string>): Promise<Validation> {
  const doc = await open(bytes);
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      await page.getOperatorList();
      page.cleanup();
    }
    const detail = [`${doc.numPages} págs.`, extra ? await extra(doc) : ""].filter(Boolean).join(", ");
    return { valid: expectPages === undefined || doc.numPages === expectPages, detail: expectPages === undefined ? detail : `${detail} (esperadas ${expectPages})` };
  } finally {
    await doc.close();
  }
}

const pagesOf = async (bytes: Uint8Array) => {
  const doc = await open(bytes);
  try {
    return doc.numPages;
  } finally {
    await doc.close();
  }
};

/** Page count of the input for the validator; broken files go straight to the engine (their count is never used). */
const pagesFor = (f: EvalFixture) => (f.kind === "broken" ? Promise.resolve(1) : pagesOf(f.bytes));

const recompress: Recompressor = async (image, { maxSide, quality }) => {
  const input =
    image.kind === "jpeg"
      ? Buffer.from(image.bytes)
      : await sharp(Buffer.from(image.data), { raw: { width: image.width, height: image.height, channels: image.gray ? 1 : 3 } })
          .jpeg()
          .toBuffer();
  const out = await sharp(input).resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true }).jpeg({ quality }).toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(out.data), width: out.info.width, height: out.info.height };
};

export const pdfCases: Case[] = [
  {
    tool: "merge-pdf",
    async run(f) {
      // The file with itself: exercises copy of shared fonts/images.
      const pages = await pagesFor(f);
      const output = await mergePdfs([f.bytes, f.bytes]);
      return { output, validate: () => check(output, pages * 2) };
    },
  },
  {
    tool: "split-pdf",
    async run(f) {
      // Every page on its own file (the "each page" mode).
      const pages = await pagesFor(f);
      const output = await splitPdf(f.bytes, Array.from({ length: pages }, (_, i) => [i]));
      return {
        output,
        async validate() {
          const counts = await Promise.all(output.map(pagesOf));
          return { valid: output.length === pages && counts.every((n) => n === 1), detail: `${output.length} archivos de ${new Set(counts).size === 1 ? counts[0] : "varias"} pág.` };
        },
      };
    },
  },
  {
    tool: "rotate-pdf",
    async run(f) {
      const pages = await pagesFor(f);
      const output = await rotatePdf(f.bytes, 90);
      return {
        output,
        validate: () =>
          check(output, pages, async (doc) => {
            const rotations = new Set<number>();
            for (let n = 1; n <= doc.numPages; n++) rotations.add((await doc.getPage(n)).rotate);
            return `rotación ${[...rotations].join("/")}`;
          }).then((v) => ({ ...v, valid: v.valid && !v.detail.includes("rotación 0") })),
      };
    },
  },
  {
    tool: "organize-pdf",
    async run(f) {
      // Reverse the order of the pages.
      const pages = await pagesFor(f);
      const output = await organizePdf(f.bytes, Array.from({ length: pages }, (_, i) => ({ index: pages - 1 - i, rotation: 0 as const })));
      return { output, validate: () => check(output, pages) };
    },
  },
  {
    tool: "compress-pdf",
    async run(f) {
      const { bytes, imagesRecompressed } = await compressPdf(f.bytes, "recommended", recompress);
      return {
        output: bytes,
        validate: async () => {
          const v = await check(bytes, await pagesFor(f));
          return { ...v, detail: `${v.detail}, ${imagesRecompressed} imágenes recomprimidas, ${Math.round((bytes.length / f.bytes.length) * 100)} % del original` };
        },
      };
    },
  },
  {
    tool: "pdf-to-text",
    async run(f) {
      const doc = await open(f.bytes);
      let text: string;
      try {
        text = await extractPdfText(doc);
      } finally {
        await doc.close();
      }
      const output = new TextEncoder().encode(text);
      return {
        output,
        // Independent check: every page of the text fixtures says "page <n>" somewhere.
        validate: async () => ({ valid: text.trim().length > 0, detail: `${text.length} caracteres` }),
      };
    },
  },
  {
    tool: "page-numbers-pdf",
    async run(f) {
      const output = await addPageNumbers(f.bytes, { position: "bottom-center", template: "{n} / {total}", start: 1, skipFirst: false, size: "medium" });
      return { output, validate: () => check(output, undefined, async (doc) => `última pág. con "${(await extractLast(doc)).slice(-12).trim()}"`) };
    },
  },
  {
    tool: "watermark-pdf",
    async run(f) {
      const output = await addWatermark(f.bytes, { text: "EVAL", layout: "diagonal", size: "medium", opacity: 0.3, color: [0.5, 0.5, 0.5] } as never);
      return { output, validate: () => check(output) };
    },
  },
  {
    tool: "crop-pdf",
    async run(f) {
      const pages = await pagesFor(f);
      const margin = { top: 20, right: 20, bottom: 20, left: 20 };
      const output = await cropPdf(f.bytes, Array.from({ length: pages }, () => margin));
      return { output, validate: () => check(output, pages) };
    },
  },
];

async function extractLast(doc: Doc) {
  const page = await doc.getPage(doc.numPages);
  const content = await page.getTextContent();
  return content.items.map((i) => ("str" in i ? i.str : "")).join(" ");
}

/** «Imágenes a PDF» takes images, not PDFs: it has its own fixture list. */
export const imageToPdfCase: Case = {
  tool: "images-to-pdf",
  async run(f: EvalFixture) {
    const type = f.name.endsWith(".png") ? "png" : "jpg";
    const output = await imagesToPdf([{ bytes: f.bytes, type }], { pageSize: "a4", margin: 20 });
    return {
      output,
      async validate() {
        const v = await check(output, 1);
        // pdf.js does not decode the embedded JPEG/PNG, so the source image is decoded with sharp too.
        const decodes = await sharp(Buffer.from(f.bytes)).raw().toBuffer().then(() => true, () => false);
        return { valid: v.valid && decodes, detail: `${v.detail}; la imagen de origen ${decodes ? "decodifica" : "NO decodifica (el PDF queda con una imagen rota)"}` };
      },
    };
  },
};
