import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isIncompleteMp4 } from "./mp4";

const box = (type: string, payload: number[] | number = 0) => {
  const body = typeof payload === "number" ? new Array<number>(payload).fill(0) : payload;
  const out = new Uint8Array(8 + body.length);
  new DataView(out.buffer).setUint32(0, out.length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  out.set(body, 8);
  return out;
};
const blobOf = (...parts: Uint8Array[]) => new Blob(parts as BlobPart[]);

describe("isIncompleteMp4", () => {
  const ftyp = box("ftyp", [...new TextEncoder().encode("M4A "), 0, 0, 0, 0]);
  it("accepts a file with a complete moov box (before or after mdat)", async () => {
    expect(await isIncompleteMp4(blobOf(ftyp, box("moov", 20), box("mdat", 100)))).toBe(false);
    expect(await isIncompleteMp4(blobOf(ftyp, box("mdat", 100), box("moov", 20)))).toBe(false);
  });
  it("flags a file cut inside mdat, without moov", async () => {
    const whole = blobOf(ftyp, box("mdat", 100), box("moov", 20));
    expect(await isIncompleteMp4(whole.slice(0, ftyp.length + 60))).toBe(true);
  });
  it("flags a file whose moov is cut or missing", async () => {
    const whole = blobOf(ftyp, box("mdat", 100), box("moov", 20));
    expect(await isIncompleteMp4(whole.slice(0, whole.size - 5))).toBe(true);
    expect(await isIncompleteMp4(blobOf(ftyp, box("mdat", 100)))).toBe(true);
  });
  it("leaves other files alone", async () => {
    expect(await isIncompleteMp4(new Blob(["hello, this is plain text"]))).toBe(false);
    expect(await isIncompleteMp4(new Blob([]))).toBe(false);
    expect(await isIncompleteMp4(blobOf(ftyp, box("meta", 40)))).toBe(false); // HEIC/AVIF-like
  });
  it("flags the truncated M4A of the evaluation bench", async () => {
    const bytes = readFileSync(join(__dirname, "../../../tests/fixtures/corrupt/audio-truncated.m4a"));
    expect(await isIncompleteMp4(new Blob([bytes]))).toBe(true);
  });
});
