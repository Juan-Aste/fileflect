// PDF compression by re-encoding embedded photos: the usual reason a PDF is
// heavy is a few full-resolution camera images. Text and vectors are kept.
import { unzlibSync } from "fflate";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNull, PDFNumber, PDFRawStream, PDFRef, type PDFObject } from "pdf-lib";
import { ConversionError } from "@/lib/convert-error";

export type CompressionLevel = "low" | "recommended" | "strong";

export const compressionSettings: Record<CompressionLevel, { maxSide: number; quality: number }> = {
  low: { maxSide: 2400, quality: 80 },
  recommended: { maxSide: 1600, quality: 65 },
  strong: { maxSide: 1100, quality: 45 },
};

export type SourceImage =
  | { kind: "jpeg"; bytes: Uint8Array; gray: boolean }
  | { kind: "raw"; data: Uint8Array; width: number; height: number; gray: boolean };

/** Re-encodes an image as JPEG within `maxSide`; null to keep the original. */
export type Recompressor = (
  image: SourceImage,
  settings: { maxSide: number; quality: number },
) => Promise<{ bytes: Uint8Array; width: number; height: number } | null>;

const name = (dict: PDFDict, key: string) => {
  const value = dict.get(PDFName.of(key));
  return value instanceof PDFName ? value.asString() : undefined;
};
const num = (dict: PDFDict, key: string) => {
  const value = dict.get(PDFName.of(key));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
};

/** Number of color components, or null for color spaces we don't touch (CMYK, Indexed, Lab...). */
function components(doc: PDFDocument, colorSpace: PDFObject | undefined): 1 | 3 | null {
  const cs = colorSpace ? doc.context.lookup(colorSpace) : undefined;
  if (cs instanceof PDFName) {
    if (cs.asString() === "/DeviceRGB") return 3;
    if (cs.asString() === "/DeviceGray") return 1;
    return null;
  }
  if (cs instanceof PDFArray && cs.size() === 2 && cs.lookup(0)?.toString() === "/ICCBased") {
    const profile = cs.lookup(1);
    const n = profile instanceof PDFRawStream ? num(profile.dict, "N") : undefined;
    return n === 3 ? 3 : n === 1 ? 1 : null;
  }
  return null;
}

/**
 * Undoes the PNG predictor of a Flate stream (PDF /Predictor 10–15): each row
 * starts with a filter tag (0 None, 1 Sub, 2 Up, 3 Average, 4 Paeth) followed
 * by `rowBytes` filtered bytes; `bpp` is bytes per pixel. Returns the plain
 * rows, or null when the data doesn't have exactly `rows` rows or a tag is unknown.
 */
export function unPngPredictor(data: Uint8Array, rowBytes: number, bpp: number, rows: number): Uint8Array | null {
  if (rowBytes < 1 || bpp < 1 || rows < 1 || data.length !== (rowBytes + 1) * rows) return null;
  const out = new Uint8Array(rowBytes * rows);
  for (let y = 0; y < rows; y++) {
    const tag = data[y * (rowBytes + 1)];
    const src = y * (rowBytes + 1) + 1;
    const row = y * rowBytes;
    const up = row - rowBytes; // previous output row; y = 0 reads as zeros
    for (let x = 0; x < rowBytes; x++) {
      const a = x >= bpp ? out[row + x - bpp]! : 0;
      const b = y ? out[up + x]! : 0;
      let pred: number;
      switch (tag) {
        case 0: pred = 0; break;
        case 1: pred = a; break;
        case 2: pred = b; break;
        case 3: pred = (a + b) >> 1; break;
        case 4: {
          const c = y && x >= bpp ? out[up + x - bpp]! : 0;
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          break;
        }
        default: return null;
      }
      out[row + x] = (data[src + x]! + pred) & 255;
    }
  }
  return out;
}

/** Undoes the TIFF predictor 2 for 8-bit samples: each sample adds the same component of the pixel to its left. */
export function unTiffPredictor(data: Uint8Array, rowBytes: number, bpp: number, rows: number): Uint8Array | null {
  if (rowBytes < 1 || bpp < 1 || rows < 1 || data.length !== rowBytes * rows) return null;
  const out = data.slice();
  for (let y = 0; y < rows; y++) {
    for (let x = bpp; x < rowBytes; x++) out[y * rowBytes + x] = (out[y * rowBytes + x]! + out[y * rowBytes + x - bpp]!) & 255;
  }
  return out;
}

/** The single /DecodeParms dict of a one-filter stream, null for none, or undefined when it can't be read. */
function decodeParms(doc: PDFDocument, dict: PDFDict): PDFDict | null | undefined {
  let parms = doc.context.lookup(dict.get(PDFName.of("DecodeParms")));
  if (parms instanceof PDFArray) {
    if (parms.size() !== 1) return undefined;
    parms = doc.context.lookup(parms.get(0));
  }
  if (parms === undefined || parms === PDFNull) return null;
  return parms instanceof PDFDict ? parms : undefined;
}

/** Undoes the predictor named in `parms` for a `width`×`height` image with `comps` 8-bit components. */
function unpredict(doc: PDFDocument, parms: PDFDict | null, data: Uint8Array, width: number, height: number, comps: number) {
  const int = (key: string, fallback: number) => {
    if (!parms) return fallback;
    const value = doc.context.lookup(parms.get(PDFName.of(key)));
    if (value === undefined) return fallback;
    return value instanceof PDFNumber ? value.asNumber() : NaN;
  };
  const predictor = int("Predictor", 1);
  if (predictor === 1) return data.length === width * height * comps ? data : null;
  // The parms must describe the same pixels as the image dict (spec defaults: Colors 1, BPC 8, Columns 1).
  if (int("Colors", 1) !== comps || int("BitsPerComponent", 8) !== 8 || int("Columns", 1) !== width) return null;
  if (predictor === 2) return unTiffPredictor(data, width * comps, comps, height);
  if (predictor >= 10 && predictor <= 15) return unPngPredictor(data, width * comps, comps, height);
  return null;
}

/** Extracts an image we can safely re-encode, or null to leave it alone. */
export function sourceImage(doc: PDFDocument, stream: PDFRawStream): SourceImage | null {
  const dict = stream.dict;
  if (name(dict, "Subtype") !== "/Image") return null;
  if (dict.get(PDFName.of("ImageMask")) || dict.get(PDFName.of("Decode"))) return null;
  const comps = components(doc, dict.get(PDFName.of("ColorSpace")));
  if (!comps || num(dict, "BitsPerComponent") !== 8) return null;
  const width = num(dict, "Width");
  const height = num(dict, "Height");
  if (!width || !height) return null;

  let filter = dict.get(PDFName.of("Filter"));
  if (filter instanceof PDFArray && filter.size() === 1) filter = filter.get(0);
  const filterName = filter instanceof PDFName ? filter.asString() : undefined;

  if (filterName === "/DCTDecode") return { kind: "jpeg", bytes: stream.contents, gray: comps === 1 };
  if (filterName !== "/FlateDecode") return null;
  // Flate: plain pixel rows, or rows behind a PNG/TIFF predictor.
  const parms = decodeParms(doc, dict);
  if (parms === undefined) return null;
  let inflated: Uint8Array;
  try {
    inflated = unzlibSync(stream.contents);
  } catch {
    return null; // corrupt or truncated Flate data
  }
  const data = unpredict(doc, parms, inflated, width, height, comps);
  return data ? { kind: "raw", data, width, height, gray: comps === 1 } : null;
}

const imageKey = (stream: PDFRawStream) => {
  // The dictionary text includes references (e.g. /SMask 7 0 R), so two images only match once their masks have merged.
  const c = stream.contents;
  let h = 2166136261;
  for (let i = 0; i < c.length; i++) h = Math.imul(h ^ c[i]!, 16777619);
  return `${c.length}:${h >>> 0}:${stream.dict.toString()}`;
};

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Replaces every reference to a duplicate by its first copy and drops the duplicates. */
function remap(doc: PDFDocument, map: Map<PDFRef, PDFRef>) {
  const fix = (obj: PDFObject | undefined): void => {
    if (obj instanceof PDFDict || obj instanceof PDFRawStream) {
      const dict = obj instanceof PDFRawStream ? obj.dict : obj;
      for (const [key, value] of dict.entries()) {
        if (value instanceof PDFRef) {
          const to = map.get(value);
          if (to) dict.set(key, to);
        } else fix(value);
      }
    } else if (obj instanceof PDFArray) {
      for (let i = 0; i < obj.size(); i++) {
        const value = obj.get(i);
        if (value instanceof PDFRef) {
          const to = map.get(value);
          if (to) obj.set(i, to);
        } else fix(value);
      }
    }
  };
  for (const [, obj] of doc.context.enumerateIndirectObjects()) fix(obj);
  for (const ref of map.keys()) doc.context.delete(ref);
}

/** Merges image streams with identical bytes and dictionary (same file merged several times, repeated logos). */
export function dedupeImages(doc: PDFDocument): number {
  let removed = 0;
  for (let round = 0; round < 6; round++) {
    const seen = new Map<string, [PDFRef, PDFRawStream][]>();
    const map = new Map<PDFRef, PDFRef>();
    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream) || name(obj.dict, "Subtype") !== "/Image") continue;
      const key = imageKey(obj);
      const group = seen.get(key) ?? [];
      const first = group.find(([, other]) => sameBytes(other.contents, obj.contents));
      if (first) map.set(ref, first[0]);
      else seen.set(key, [...group, [ref, obj]]);
    }
    if (!map.size) break;
    remap(doc, map);
    removed += map.size;
  }
  return removed;
}

export interface CompressResult {
  bytes: Uint8Array;
  imagesRecompressed: number;
}

export async function compressPdf(
  input: Uint8Array,
  level: CompressionLevel,
  recompress: Recompressor,
  onProgress?: (progress: number) => void,
): Promise<CompressResult> {
  const doc = await PDFDocument.load(input, { ignoreEncryption: true, updateMetadata: false })
    .then((loaded) => (loaded.getPageCount(), loaded)) // some broken files only fail when their page tree is read
    .catch(() => {
      throw new ConversionError("fileDamaged");
    });
  const settings = compressionSettings[level];
  const streams = doc.context
    .enumerateIndirectObjects()
    .filter(([, obj]) => obj instanceof PDFRawStream && name(obj.dict, "Subtype") === "/Image");

  let imagesRecompressed = 0;
  for (const [i, [ref, obj]] of streams.entries()) {
    const stream = obj as PDFRawStream;
    try {
      const source = sourceImage(doc, stream);
      const out = source && (await recompress(source, settings));
      // Only swap when it is clearly smaller.
      if (out && out.bytes.length < stream.contents.length * 0.9) {
        const dict = stream.dict.clone(doc.context);
        dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
        dict.set(PDFName.of("Width"), PDFNumber.of(out.width));
        dict.set(PDFName.of("Height"), PDFNumber.of(out.height));
        dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
        dict.delete(PDFName.of("DecodeParms"));
        if (source.gray) dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceGray"));
        doc.context.assign(ref, PDFRawStream.of(dict, out.bytes));
        imagesRecompressed++;
      }
    } catch (error) {
      // A broken or exotic image is left untouched; the rest still compresses.
      console.warn("Skipping image", ref.toString(), error);
    }
    onProgress?.((i + 1) / (streams.length || 1));
  }

  dedupeImages(doc);
  const bytes = await doc.save({ useObjectStreams: true });
  // Never hand back something bigger than what the user gave us.
  return bytes.length < input.length ? { bytes, imagesRecompressed } : { bytes: input, imagesRecompressed: 0 };
}
