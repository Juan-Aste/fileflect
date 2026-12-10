import { describe, expect, it } from "vitest";
import { planFile, rateChoices, runToolId, shownRate, type AudioSettings } from "./edit-plan";

const base: AudioSettings = { open: [], target: "mp3", bitrate: 192, trim: null, channels: "original", rate: "44100", normalize: "loudness" };

describe("audio tool plan", () => {
  it("counts a run as the open section's tool, the converter with none and the page's tool with several", () => {
    expect(runToolId([], "trim-audio")).toBe("audio-converter");
    expect(runToolId(["normalize"], "audio-converter")).toBe("normalize-audio");
    expect(runToolId(["trim", "normalize"], "adjust-audio")).toBe("adjust-audio");
  });

  it("converts without edits when every section is closed, even with values set", () => {
    const s = { ...base, trim: { range: { start: 1, end: 2 }, fadeIn: true, fadeOut: false }, channels: "1" as const };
    expect(planFile(s, "wav")).toEqual({ target: "mp3", bitrate: 192, edit: {} });
  });

  it("joins trim, fades, channels, rate and normalize in one edit", () => {
    const s: AudioSettings = {
      ...base,
      open: ["trim", "adjust", "normalize"],
      trim: { range: { start: 0.5, end: 1.5 }, fadeIn: true, fadeOut: false },
      channels: "1",
      rate: "48000",
      normalize: "peak",
    };
    expect(planFile(s, "wav")).toEqual({
      target: "mp3",
      bitrate: 192,
      edit: { trim: { start: 0.5, end: 1.5 }, fadeIn: 2, fadeOut: 0, channels: 1, sampleRate: 48000, normalize: "peak" },
    });
  });

  it("keeps each file's format with 'same' (MP3 when it can't be written)", () => {
    const s = { ...base, target: "same" as const, open: ["normalize"] as const };
    expect(planFile(s, "flac").target).toBe("flac");
    expect(planFile(s, "aiff").target).toBe("aiff");
    expect(planFile(s, "webm").target).toBe("mp3");
  });

  it("runs Opus at 48 kHz and at most 256 kbps; MP3 has no 'original' rate", () => {
    const opus = planFile({ ...base, open: ["adjust"], target: "ogg", bitrate: 320, rate: "22050" }, "wav");
    expect(opus).toEqual({ target: "ogg", bitrate: 256, edit: {} });
    expect(rateChoices("mp3")).toEqual(["22050", "44100", "48000"]);
    expect(rateChoices("wav")).toEqual(["original", "22050", "44100", "48000"]);
    expect(shownRate("mp3", "original")).toBe("44100");
    expect(planFile({ ...base, open: ["adjust"], rate: "original" }, "wav").edit).toEqual({ sampleRate: 44100 });
    expect(planFile({ ...base, open: ["adjust"], target: "wav", rate: "original" }, "mp3").edit).toEqual({});
  });
});
