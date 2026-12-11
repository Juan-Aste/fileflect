// Image family, Node part: the pure-JS engines of src/lib/image (metadata stripping, damage check,
// TIFF decoding, BMP writer). The WASM codecs (@jsquash JPEG/PNG/WEBP/AVIF, HEIC) cannot load in
// Node (they fetch their .wasm from the page URL), so conversion, compression and resizing are
// measured in the browser bench (21.2c). Reference decoder: sharp (libvips), which the engine does not use.
import { join } from "node:path";
import exifr from "exifr";
import sharp from "sharp";
import * as UTIF from "utif2";
import { encodeBmp } from "@/lib/image/bmp";
import { isDamagedImage } from "@/lib/image/integrity";
import { stripJpeg, stripPng, stripWebp } from "@/lib/image/metadata";
import { SHARED, fromRepo } from "../fixtures";
import type { Case, EvalFixture } from "../lib";

const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));
const ext = (f: EvalFixture) => f.name.slice(f.name.lastIndexOf(".") + 1);

export async function imageNodeFixtures(): Promise<EvalFixture[]> {
  const noise = Buffer.alloc(4000 * 3000 * 3);
  for (let j = 0; j < noise.length; j++) noise[j] = (j * 31 + ((j >> 3) % 251)) & 255;
  const big = await sharp(noise, { raw: { width: 4000, height: 3000, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
  return [
    fromRepo("common", "photo.jpg", "foto JPG 1000×750", join(SHARED, "photo.jpg")),
    fromRepo("common", "image.png", "PNG", join(SHARED, "image.png")),
    fromRepo("common", "image.webp", "WEBP", join(SHARED, "image.webp")),
    fromRepo("common", "image.tiff", "TIFF", join(SHARED, "image.tiff")),
    { kind: "large", name: "large-12mp.jpg", note: "JPG de 4000×3000 con ruido (~10 MB)", bytes: new Uint8Array(big), source: "generated" },
    fromRepo("rare", "exif-gps.jpg", "JPG con GPS en EXIF", join(SHARED, "exif-gps.jpg")),
    fromRepo("rare", "exif-gps.png", "PNG con GPS en EXIF", join(SHARED, "exif-gps.png")),
    fromRepo("rare", "exif-gps.webp", "WEBP con GPS en EXIF", join(SHARED, "exif-gps.webp")),
    fromRepo("rare", "photo-alpha.png", "PNG con transparencia", join(SHARED, "photo-alpha.png")),
    corrupt("truncated.jpg", "JPG cortado"),
    corrupt("truncated.png", "PNG cortado"),
    corrupt("garbage.png", "bytes al azar con extensión .png"),
    corrupt("text-as.jpg", "texto con extensión .jpg"),
    corrupt("empty.png", "PNG de 0 bytes"),
  ];
}

const stripFor = { jpg: stripJpeg, png: stripPng, webp: stripWebp } as const;
const hasGps = async (bytes: Uint8Array) => {
  try {
    const t = (await exifr.gps(Buffer.from(bytes))) as { latitude?: number } | undefined;
    return typeof t?.latitude === "number";
  } catch {
    return false;
  }
};

export const imageCases: Case[] = [
  {
    tool: "remove-metadata",
    applies: (f) => ext(f) in stripFor,
    async run(f) {
      const out = stripFor[ext(f) as keyof typeof stripFor](f.bytes);
      return {
        output: out.bytes,
        async validate() {
          const before = await sharp(Buffer.from(f.bytes)).metadata();
          const after = await sharp(Buffer.from(out.bytes)).metadata();
          const gps = await hasGps(out.bytes);
          return { valid: !gps && before.width === after.width && before.height === after.height, detail: `${after.width}×${after.height} intactos, GPS ${(await hasGps(f.bytes)) ? "había" : "no había"} → ${gps ? "sigue" : "ya no está"}` };
        },
      };
    },
  },
  {
    tool: "damaged-image-check",
    applies: (f) => ext(f) === "jpg" || ext(f) === "png",
    async run(f) {
      const damaged = isDamagedImage(f.bytes, ext(f));
      return {
        output: new TextEncoder().encode(String(damaged)),
        async validate() {
          const reference = await (async () => sharp(Buffer.from(f.bytes)).stats())().then(() => false, () => true);
          return { valid: damaged === reference, detail: `el motor dice ${damaged ? "dañada" : "sana"}; sharp ${reference ? "no la puede leer" : "la lee entera"}` };
        },
      };
    },
  },
  {
    tool: "image-to-bmp",
    applies: (f) => ["jpg", "png", "webp"].includes(ext(f)) && f.kind !== "broken",
    async run(f) {
      const { data, info } = await sharp(Buffer.from(f.bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const out = new Uint8Array(encodeBmp({ width: info.width, height: info.height, data: new Uint8ClampedArray(data) }));
      return {
        output: out,
        async validate() {
          const v = new DataView(out.buffer);
          return { valid: out[0] === 0x42 && v.getInt32(18, true) === info.width && v.getInt32(22, true) === info.height, detail: `${info.width}×${info.height}, cabecera BMP correcta` };
        },
      };
    },
  },
  {
    tool: "tiff-decode",
    applies: (f) => ext(f) === "tiff",
    async run(f) {
      const buf = f.bytes.buffer.slice(f.bytes.byteOffset, f.bytes.byteOffset + f.bytes.byteLength) as ArrayBuffer;
      const [ifd] = UTIF.decode(buf);
      if (!ifd) throw new Error("TIFF vacío");
      UTIF.decodeImage(buf, ifd);
      const rgba = UTIF.toRGBA8(ifd);
      return {
        output: new Uint8Array(rgba),
        async validate() {
          const ref = await sharp(Buffer.from(f.bytes)).metadata();
          return { valid: ref.width === ifd.width && ref.height === ifd.height, detail: `${ifd.width}×${ifd.height} (sharp ${ref.width}×${ref.height})` };
        },
      };
    },
  },
];

export const imageGroups = [{ cases: imageCases, fixtures: imageNodeFixtures }];
