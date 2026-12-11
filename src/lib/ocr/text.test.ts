import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanOcrText, estimateLineHeight, OCR_MAX_SIDE, ocrEnlargeFactor, ocrSize } from "./text";
import { TESSDATA_VARIANT, TESSERACT_CORE_VERSION, TESSERACT_VERSION } from "./assets";

const version = (pkg: string) => JSON.parse(readFileSync(join(__dirname, "../../../node_modules", pkg, "package.json"), "utf8")).version;

describe("ocr helpers", () => {
  it("only enlarges when asked, and reduces huge ones", () => {
    expect(ocrSize(900, 300)).toEqual({ width: 900, height: 300 });
    expect(ocrSize(200, 100)).toEqual({ width: 200, height: 100 });
    expect(ocrSize(2000, 1500)).toEqual({ width: 2000, height: 1500 });
    expect(ocrSize(8000, 6000)).toEqual({ width: 4000, height: 3000 });
    expect(ocrSize(600, 800, 2)).toEqual({ width: 1200, height: 1600 });
    expect(Math.max(...Object.values(ocrSize(1500, 1000, 3)))).toBeLessThanOrEqual(OCR_MAX_SIDE);
  });

  it("measures text lines and enlarges only tiny ones", () => {
    const lines = (count: number, lineHeight: number, pitch: number) => {
      const width = 200;
      const height = count * pitch + 20;
      const gray = new Uint8Array(width * height).fill(255);
      for (let l = 0; l < count; l++) for (let y = 0; y < lineHeight; y++) for (let x = 10; x < 190; x++) if ((x >> 2) % 3 !== 0) gray[(10 + l * pitch + y) * width + x] = 20;
      return { gray, width, height };
    };
    const small = lines(8, 5, 8);
    expect(estimateLineHeight(small.gray, small.width, small.height)).toBe(5);
    const normal = lines(8, 14, 20);
    expect(estimateLineHeight(normal.gray, normal.width, normal.height)).toBe(14);
    // Light text on a dark page counts the same.
    const inverted = lines(8, 5, 8);
    inverted.gray.forEach((v, i) => (inverted.gray[i] = 255 - v));
    expect(estimateLineHeight(inverted.gray, inverted.width, inverted.height)).toBe(5);
    // Not text: blank, one line, flat noise.
    expect(estimateLineHeight(new Uint8Array(200 * 100).fill(255), 200, 100)).toBe(0);
    const one = lines(1, 5, 8);
    expect(estimateLineHeight(one.gray, one.width, one.height)).toBe(0);
    expect(ocrEnlargeFactor(5)).toBeCloseTo(1.8);
    expect(ocrEnlargeFactor(3)).toBe(3);
    expect(ocrEnlargeFactor(7)).toBe(1);
    expect(ocrEnlargeFactor(14)).toBe(1);
    expect(ocrEnlargeFactor(0)).toBe(1);
  });

  it("cleans tesseract's output", () => {
    expect(cleanOcrText("今天 天 气 很 好\n我 们 去 公园 散步\n", "zh")).toBe("今天天气很好\n我们去公园散步\n");
    expect(cleanOcrText("Hola  mundo   \n\n\n\nfin  \r\n", "es")).toBe("Hola  mundo\n\nfin\n");
    expect(cleanOcrText("  \n \n", "en")).toBe("");
    // Latin text keeps its spaces, also next to Chinese.
    expect(cleanOcrText("PDF 文件 abc", "zh")).toBe("PDF 文件 abc\n");
  });

  it("the served asset versions match the installed packages", () => {
    expect(version("tesseract.js")).toBe(TESSERACT_VERSION);
    expect(version("tesseract.js-core")).toBe(TESSERACT_CORE_VERSION);
    expect(TESSDATA_VARIANT).toBe("4.0.0_best_int");
  });
});
