import { describe, expect, it } from "vitest";
import { addStep, orientImage, orientRect, orientedSize, stepOrientation, UPRIGHT, type Orientation, type OrientStep } from "./orient";
import type { RawImage } from "./pixels";

/** 3 × 2 image whose pixel (x, y) has red = 10·x + y + 1 (so every pixel is unique). */
function sample(width = 3, height = 2): RawImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([10 * x + y + 1, 0, 0, 255], (y * width + x) * 4);
  return { data, width, height };
}

const red = (img: RawImage, x: number, y: number) => img.data[(y * img.width + x) * 4]!;
const reds = (img: RawImage) => Array.from({ length: img.height }, (_, y) => Array.from({ length: img.width }, (_, x) => red(img, x, y)));

/** Same crop as the worker: copy the rows of the rectangle. */
function cut(img: RawImage, r: { x: number; y: number; width: number; height: number }): RawImage {
  const data = new Uint8ClampedArray(r.width * r.height * 4);
  for (let row = 0; row < r.height; row++) {
    const start = ((r.y + row) * img.width + r.x) * 4;
    data.set(img.data.subarray(start, start + r.width * 4), row * r.width * 4);
  }
  return { data, width: r.width, height: r.height };
}

const o = (rotate: Orientation["rotate"], flipH = false, flipV = false): Orientation => ({ rotate, flipH, flipV });

describe("orientImage", () => {
  // Original:  1 11 21
  //            2 12 22
  it.each([
    [o(0), [[1, 11, 21], [2, 12, 22]]],
    [o(90), [[2, 1], [12, 11], [22, 21]]],
    [o(180), [[22, 12, 2], [21, 11, 1]]],
    [o(270), [[21, 22], [11, 12], [1, 2]]],
    [o(0, true), [[21, 11, 1], [22, 12, 2]]],
    [o(0, false, true), [[2, 12, 22], [1, 11, 21]]],
    [o(90, true), [[1, 2], [11, 12], [21, 22]]],
    [o(90, false, true), [[22, 21], [12, 11], [2, 1]]],
    [o(270, true, true), [[2, 1], [12, 11], [22, 21]]],
  ])("%o", (orientation, expected) => {
    expect(reds(orientImage(sample(), orientation))).toEqual(expected);
  });

  it("returns the same image when upright, and keeps alpha untouched", () => {
    const img = sample();
    expect(orientImage(img, UPRIGHT)).toBe(img);
    img.data[3] = 7;
    const out = orientImage(img, o(90));
    expect(out.data[(0 * out.width + 1) * 4 + 3]).toBe(7); // (0, 0) went to the top-right corner
  });

  it("works on a view that doesn't start on a 4-byte boundary", () => {
    const img = sample();
    const bytes = new Uint8ClampedArray(img.data.length + 1);
    bytes.set(img.data, 1);
    const view = { data: bytes.subarray(1), width: 3, height: 2 };
    expect(reds(orientImage(view, o(270)))).toEqual([[21, 22], [11, 12], [1, 2]]);
  });

  it("handles a single row or column", () => {
    expect(reds(orientImage(sample(3, 1), o(90)))).toEqual([[1], [11], [21]]);
    expect(reds(orientImage(sample(1, 3), o(90, true)))).toEqual([[1, 2, 3]]);
  });
});

describe("turn, then crop (the combined step of the crop tool)", () => {
  it("cuts the rectangle out of the turned image: size and corner pixel", () => {
    // 5 × 4 turned right is 4 × 5; take its bottom-right 2 × 3.
    const turned = orientImage(sample(5, 4), o(90));
    expect(orientedSize({ width: 5, height: 4 }, o(90))).toEqual({ width: 4, height: 5 });
    const out = cut(turned, { x: 2, y: 2, width: 2, height: 3 });
    expect([out.width, out.height]).toEqual([2, 3]);
    // Turned right, the bottom-right corner is the original's top-right (4, 0).
    expect(red(out, 1, 2)).toBe(41);
    // Its top-left (2, 2) comes from the original (2, 1).
    expect(red(out, 0, 0)).toBe(22);
  });

  it("orientRect follows the same pixels as orientImage", () => {
    const img = sample(5, 4);
    const rect = { x: 1, y: 0, width: 3, height: 2 };
    for (const orientation of [o(90), o(180), o(270), o(0, true), o(0, false, true), o(90, true), o(270, false, true)]) {
      const before = cut(img, rect);
      const after = cut(orientImage(img, orientation), orientRect(rect, img, orientation));
      // Same pixels, just turned like the image.
      expect(reds(after)).toEqual(reds(orientImage(before, orientation)));
    }
  });
});

describe("addStep", () => {
  const steps: OrientStep[] = ["left", "right", "flipH", "flipV"];

  it("is the same as applying the step to what is shown", () => {
    const img = sample(3, 2);
    let state = UPRIGHT;
    let shown = img;
    // A fixed sequence that goes through every combination.
    for (const step of ["right", "flipH", "right", "flipV", "left", "left", "flipH", "flipV", "right", "flipV"] as OrientStep[]) {
      state = addStep(state, step);
      shown = orientImage(shown, stepOrientation(step));
      expect(reds(orientImage(img, state)), `${step} → ${JSON.stringify(state)}`).toEqual(reds(shown));
      expect(state.flipV).toBe(false);
    }
  });

  it("undoes itself", () => {
    expect(addStep(addStep(UPRIGHT, "right"), "left")).toEqual(UPRIGHT);
    for (const step of steps.slice(2)) expect(addStep(addStep(o(90), step), step)).toEqual(o(90));
    expect([1, 2, 3, 4].reduce((s) => addStep(s, "right"), UPRIGHT)).toEqual(UPRIGHT);
  });
});
