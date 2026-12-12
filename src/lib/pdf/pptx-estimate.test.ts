import { describe, expect, it } from "vitest";
import { estimatePptxMb, PPTX_WARN_PAGES } from "./pptx-estimate";

describe("estimatePptxMb", () => {
  it("scales with pages and gives a range", () => {
    const { min, max } = estimatePptxMb(300, false);
    expect(min).toBe(6);
    expect(max).toBe(180);
  });
  it("high quality weighs about twice as much", () => {
    expect(estimatePptxMb(100, true).max).toBeGreaterThan(estimatePptxMb(100, false).max * 2);
  });
  it("never says less than 1 MB and min <= max", () => {
    const e = estimatePptxMb(1, false);
    expect(e.min).toBe(1);
    expect(e.min).toBeLessThanOrEqual(e.max);
    expect(PPTX_WARN_PAGES).toBeGreaterThan(1);
  });
});
