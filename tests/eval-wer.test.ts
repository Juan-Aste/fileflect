import { describe, expect, it } from "vitest";
import { werWords, wordErrorRate } from "../scripts/eval/wer";

describe("eval bench: word error rate", () => {
  it("normalizes case, accents and punctuation", () => {
    expect(werWords("¡Hola, Mundo! Transcripción: ÑANDÚ.")).toEqual(["hola", "mundo", "transcripcion", "nandu"]);
    expect(wordErrorRate("Gracias por escuchar.", "gracias por escuchar")).toBe(0);
  });

  it("counts substitutions, deletions and insertions over the reference words", () => {
    expect(wordErrorRate("the quick brown fox", "the quick red fox")).toBe(0.25);
    expect(wordErrorRate("the quick brown fox", "the brown fox")).toBe(0.25);
    expect(wordErrorRate("the quick brown fox", "the very quick brown fox")).toBe(0.25);
    expect(wordErrorRate("one two", "three four five six")).toBe(2);
  });

  it("handles empty texts", () => {
    expect(wordErrorRate("", "")).toBe(0);
    expect(wordErrorRate("", "noise")).toBe(1);
    expect(wordErrorRate("hello world", "")).toBe(1);
  });
});
