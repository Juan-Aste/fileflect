import { describe, expect, it } from "vitest";
import { cutAlpha, softMask } from "./cutout";

const opaque = () => 255;

/** Binary work mask (0/1) from a predicate, softened like the production masks (softMask r1). */
function mask(w: number, h: number, inside: (x: number, y: number) => boolean) {
  const bin = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bin[y * w + x] = inside(x, y) ? 1 : 0;
  return softMask(bin, w, h, 1);
}

describe("cutAlpha", () => {
  it("returns width × height alpha and checks the mask size", () => {
    const m = mask(40, 30, (x) => x < 20);
    expect(cutAlpha(m, 40, 30, 123, 77, opaque)).toHaveLength(123 * 77);
    expect(() => cutAlpha(m, 40, 31, 10, 10, opaque)).toThrow("Wrong mask size");
  });

  it("keeps the inside opaque and the outside clear, up to the image edges", () => {
    const m = mask(40, 30, (x) => x < 20);
    const W = 160;
    const H = 120;
    const a = cutAlpha(m, 40, 30, W, H, opaque);
    for (const y of [0, 1, 60, H - 2, H - 1]) {
      for (const x of [0, 1, 40, 70]) expect(a[y * W + x]).toBe(255);
      for (const x of [90, 120, W - 2, W - 1]) expect(a[y * W + x]).toBe(0);
    }
  });

  it("turns a straight edge scaled ×4 into a ramp about 1–2 px wide, centered on the edge", () => {
    const m = mask(40, 30, (x) => x < 20);
    const W = 160;
    const a = cutAlpha(m, 40, 30, W, 120, opaque);
    const row = Array.from(a.subarray(60 * W, 61 * W));
    const soft = row.filter((v) => v > 0 && v < 255).length;
    expect(soft).toBeGreaterThanOrEqual(1);
    expect(soft).toBeLessThanOrEqual(2);
    // The edge of the work mask is at x = 20 work px = 80 output px.
    expect(row[78]).toBe(255);
    expect(row[81]).toBe(0);
    for (let x = 1; x < W; x++) expect(row[x]!).toBeLessThanOrEqual(row[x - 1]!);
  });

  it("smooths a staircase diagonal: monotonic across it and a narrow edge", () => {
    const m = mask(40, 40, (x, y) => x + y < 40);
    const W = 160;
    const a = cutAlpha(m, 40, 40, W, W, opaque);
    let soft = 0;
    for (let y = 0; y < W; y++) {
      for (let x = 1; x < W; x++) expect(a[y * W + x]!).toBeLessThanOrEqual(a[y * W + x - 1]!);
      for (let x = 0; x < W; x++) if (a[y * W + x]! > 0 && a[y * W + x]! < 255) soft++;
    }
    // One work-pixel stair is 4 output px; a smooth diagonal edge leaves ~1.5·√2 soft px per row.
    expect(soft / W).toBeLessThanOrEqual(3.5);
    // Work pixel centers with x + y ≤ 39 are inside, so the edge is x + y = 40.5 work px = 162 output px
    // (pixel centers at x + 0.5): the 0.5 level follows that line within a pixel, without stairs.
    for (let y = 10; y < W - 10; y++) {
      const row = a.subarray(y * W, (y + 1) * W);
      const cross = row.findIndex((v) => v < 128);
      expect(Math.abs(cross - (W + 1 - y))).toBeLessThanOrEqual(1);
    }
  });

  it("multiplies by the photo's own alpha", () => {
    const m = mask(20, 20, (x) => x < 10);
    const W = 40;
    const own = (p: number) => ((p % W) < 5 ? 100 : 255);
    const a = cutAlpha(m, 20, 20, W, W, own);
    expect(a[10 * W + 2]).toBe(100);
    expect(a[10 * W + 10]).toBe(255);
    expect(a[10 * W + 35]).toBe(0);
    const half = cutAlpha(new Uint8Array(4).fill(255), 2, 2, 3, 3, () => 128);
    expect([...half]).toEqual(Array(9).fill(128));
  });

  it("handles a 1 × 1 mask and masks larger than the output", () => {
    expect([...cutAlpha(Uint8Array.of(255), 1, 1, 3, 2, opaque)]).toEqual(Array(6).fill(255));
    expect([...cutAlpha(Uint8Array.of(0), 1, 1, 3, 2, opaque)]).toEqual(Array(6).fill(0));
    expect([...cutAlpha(Uint8Array.of(255), 1, 1, 1, 1, opaque)]).toEqual([255]);
    const m = mask(80, 60, (x) => x < 40);
    const a = cutAlpha(m, 80, 60, 20, 15, opaque);
    expect(a).toHaveLength(300);
    expect(a[7 * 20 + 2]).toBe(255);
    expect(a[7 * 20 + 17]).toBe(0);
  });

  it("handles a work mask with a different aspect than the output", () => {
    const m = mask(30, 20, (x) => x < 15);
    const a = cutAlpha(m, 30, 20, 90, 100, opaque);
    expect(a[50 * 90 + 10]).toBe(255);
    expect(a[50 * 90 + 80]).toBe(0);
  });
});
