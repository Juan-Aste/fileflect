import { describe, expect, it } from "vitest";
import { choosePageFormat, pageColorStats } from "./page-format";

const W = 600;
const H = 800;

function page(paint: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [r, g, b] = paint(x, y);
      data.set([r, g, b, 255], (y * W + x) * 4);
    }
  return { width: W, height: H, data };
}

/** Lines of "text": dark strokes with antialiased edges in every gray, on white. */
function textPage(ink: [number, number, number] = [0, 0, 0], lines = 40) {
  return page((x, y) => {
    const line = y % Math.floor(H / lines);
    if (x < 50 || x > W - 50 || line < 4 || line > 14) return [255, 255, 255];
    // Glyph-like strokes: solid core, a ramp of grays at the edges.
    const phase = (x * 7 + line * 13) % 23;
    const t = phase < 4 ? 1 : phase < 10 ? (10 - phase) / 6 : 0;
    return ink.map((c) => Math.round(255 - (255 - c) * t)) as [number, number, number];
  });
}

describe("choosePageFormat", () => {
  it("puts text with gray antialiasing in a palette PNG", () => {
    const stats = pageColorStats(textPage());
    expect(stats.outsideColored).toBe(0);
    expect(choosePageFormat(stats)).toBe("png");
  });

  it("puts text in a few flat colors in a palette PNG", () => {
    const red = textPage([200, 30, 30]);
    const blue = textPage([20, 60, 180]);
    const mixed = { ...red, data: red.data.map((v, i) => (Math.floor(i / 4 / W) > H / 2 ? blue.data[i]! : v)) };
    expect(choosePageFormat(mixed)).toBe("png");
  });

  it("keeps photos and color gradients as JPEG", () => {
    const noise = (x: number, y: number) => ((x * 2654435761) ^ (y * 40503)) & 15;
    expect(choosePageFormat(page((x, y) => [(x * 255) / W, (y * 255) / H, 128]))).toBe("jpeg");
    expect(choosePageFormat(page((x, y) => [120 + noise(x, y) * 4, 90 + noise(y, x) * 5, 60 + ((x + y) % 50)]))).toBe("jpeg");
  });

  it("keeps a gray photo as JPEG (16 grays would band it)", () => {
    expect(choosePageFormat(page((x, y) => {
      const v = Math.round(((x + y) * 255) / (W + H));
      return [v, v, v];
    }))).toBe("jpeg");
  });

  it("keeps a text page with a photo on part of it as JPEG", () => {
    const text = textPage();
    const photo = page((x, y) => [(x * 255) / W, (y * 255) / H, (x + y) % 256]);
    const mixed = { ...text, data: text.data.map((v, i) => {
      const p = i >> 2;
      const [x, y] = [p % W, Math.floor(p / W)];
      return x > 100 && x < 300 && y > 100 && y < 250 ? photo.data[i]! : v;
    }) };
    expect(choosePageFormat(mixed)).toBe("jpeg");
  });

  it("samples a grid of about 300 pixels on the longer side", () => {
    const stats = pageColorStats(page(() => [255, 255, 255]));
    expect(stats.samples).toBe(Math.ceil(W / 3) * Math.ceil(H / 3));
    expect(stats.colors).toBe(1);
    expect(choosePageFormat(stats)).toBe("png");
  });
});
