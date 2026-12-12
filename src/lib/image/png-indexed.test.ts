import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { encodeIndexedPng, packRows, paletteBitDepth, quantizedPng } from "./png-indexed";

describe("encodeIndexedPng", () => {
  it("writes a palette PNG that decoders read back pixel for pixel", async () => {
    const palette = [
      [255, 0, 0],
      [0, 0, 255, 128],
      [0, 255, 0],
    ];
    const indices = new Uint8Array([0, 1, 2, 2, 1, 0]);
    const png = Buffer.from(encodeIndexedPng(3, 2, indices, palette));
    const meta = await sharp(png).metadata();
    expect(meta.format).toBe("png");
    expect(meta.isPalette).toBe(true);
    expect([meta.width, meta.height]).toEqual([3, 2]);
    const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const expected = [...indices].flatMap((i) => [palette[i]![0], palette[i]![1], palette[i]![2], palette[i]![3] ?? 255]);
    expect([...data]).toEqual(expected);
  });

  it("rejects bad palettes and sizes", () => {
    expect(() => encodeIndexedPng(1, 1, new Uint8Array(1), [])).toThrow();
    expect(() => encodeIndexedPng(2, 2, new Uint8Array(3), [[0, 0, 0]])).toThrow();
    expect(() => encodeIndexedPng(1, 1, new Uint8Array([2]), [[0, 0, 0], [1, 1, 1]])).toThrow();
  });

  it("uses the smallest bit depth the palette allows", () => {
    expect([1, 2, 3, 4, 5, 16, 17, 256].map(paletteBitDepth)).toEqual([1, 1, 2, 2, 4, 4, 8, 8]);
  });

  it("packs rows high bits first, each row padded to a byte after its filter byte", () => {
    // 5 pixels at 2 bits: 0b00_01_10_11, 0b01_000000 (padding).
    expect([...packRows(5, 1, new Uint8Array([0, 1, 2, 3, 1]), 2)]).toEqual([0, 0b00011011, 0b01000000]);
    expect([...packRows(3, 2, new Uint8Array([1, 0, 1, 0, 1, 1]), 1)]).toEqual([0, 0b10100000, 0, 0b01100000]);
    expect([...packRows(3, 1, new Uint8Array([15, 2, 9]), 4)]).toEqual([0, 0xf2, 0x90]);
  });

  // Odd widths exercise the padding at the end of each row; every palette size picks its own depth.
  it.each([1, 2, 3, 4, 5, 8, 15, 16, 17, 40, 256])("reads back pixel for pixel with %i colors", async (colors) => {
    const [width, height] = [37, 11];
    const palette = Array.from({ length: colors }, (_, i) => [(i * 53) % 256, (i * 97) % 256, (i * 29) % 256, i === colors - 1 && colors > 1 ? 64 : 255]);
    const indices = Uint8Array.from({ length: width * height }, (_, i) => (i * 7 + (i >> 3)) % colors);
    const png = Buffer.from(encodeIndexedPng(width, height, indices, palette));
    expect(png[24]).toBe(paletteBitDepth(colors)); // IHDR bit depth
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([width, height]);
    const expected = [...indices].flatMap((i) => palette[i]!);
    expect([...data]).toEqual(expected);
  });

  it("packs a 16-color page much smaller than one byte per pixel would", () => {
    const [width, height] = [600, 400];
    const indices = Uint8Array.from({ length: width * height }, (_, i) => ((i % width) * 16) / width);
    const palette = Array.from({ length: 16 }, (_, i) => [i * 17, i * 17, i * 17]);
    const packed = encodeIndexedPng(width, height, indices, palette).byteLength;
    const unpacked = encodeIndexedPng(width, height, indices, [...palette, [1, 2, 3]]).byteLength;
    expect(packed).toBeLessThan(unpacked);
  });
});

describe("quantizedPng", () => {
  const gradient = (width: number, height: number, alpha: boolean) => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        data.set([(x * 255) / width, (y * 255) / height, 128, alpha && x < width / 2 ? 0 : 255], i);
      }
    return { width, height, data };
  };

  it("keeps at most the asked number of colors and is smaller than the RGBA PNG", async () => {
    const image = gradient(256, 256, false);
    const png = Buffer.from(await quantizedPng(image, 64));
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([256, 256]);
    const colors = new Set<number>();
    for (let i = 0; i < data.length; i += 4) colors.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
    expect(colors.size).toBeLessThanOrEqual(64);
    const rgba = await sharp(Buffer.from(image.data), { raw: { width: 256, height: 256, channels: 4 } }).png().toBuffer();
    expect(png.length).toBeLessThan(rgba.length);
  });

  it("keeps transparency", async () => {
    const png = Buffer.from(await quantizedPng(gradient(64, 64, true), 256));
    const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(data[3]).toBe(0); // left half transparent
    expect(data[(63) * 4 + 3]).toBe(255); // right edge opaque
  });
});
