// The audio tool (phase 20.4g): converting plus optional sections (trim,
// channels and sample rate, normalize), all applied in one convertAudio call.
// Pure settings → per-file plan, so it can be tested without the engine.
import type { FormatId } from "@/config/formats";
import type { AudioEdit } from "./convert";
import type { NormalizeMode } from "./normalize";
import { audioSampleRates, audioTargets, type AudioBitrate, type AudioSampleRate, type AudioTarget } from "./options";
import type { TrimRange } from "./time";

export const audioSections = ["trim", "adjust", "normalize"] as const;
export type AudioSection = (typeof audioSections)[number];

export type AudioToolId = "audio-converter" | "trim-audio" | "adjust-audio" | "normalize-audio";
export const sectionTool: Record<AudioSection, AudioToolId> = { trim: "trim-audio", adjust: "adjust-audio", normalize: "normalize-audio" };

/** Length of each fade when it's on (capped at half the selection by the engine). */
export const FADE_SECONDS = 2;

export type OutputTarget = "same" | AudioTarget;
export type Channels = "original" | "1" | "2";
export type Rate = "original" | `${AudioSampleRate}`;

export interface AudioSettings {
  open: readonly AudioSection[];
  target: OutputTarget;
  bitrate: AudioBitrate;
  /** Trim section (used only when open). */
  trim: { range: TrimRange; fadeIn: boolean; fadeOut: boolean } | null;
  /** Channels and sample rate section. */
  channels: Channels;
  rate: Rate;
  /** Normalize section. */
  normalize: NormalizeMode;
}

/** Keeps the output in the input's format when the audio tools can write it, else MP3. */
export const sameTarget = (from: FormatId | null): AudioTarget => ((audioTargets as readonly string[]).includes(from ?? "") ? (from as AudioTarget) : "mp3");

/** What a run counts as (button, stats, time limit): the one open section's tool, the converter with none, the page's own tool with several. */
export function runToolId(open: readonly AudioSection[], own: AudioToolId): AudioToolId {
  if (open.length === 0) return "audio-converter";
  if (open.length === 1) return sectionTool[open[0]!];
  return own;
}

/** Sample rates offered: MP3 is always resampled (44.1 kHz unless chosen), so it has no "original". */
export const rateChoices = (target: OutputTarget): Rate[] =>
  target === "mp3" ? audioSampleRates.map((r) => `${r}` as Rate) : ["original", ...audioSampleRates.map((r) => `${r}` as Rate)];

/** The rate shown as chosen: "original" reads as 44.1 kHz for MP3. */
export const shownRate = (target: OutputTarget, rate: Rate): Rate => (target === "mp3" && rate === "original" ? "44100" : rate);

export const isLossy = (target: AudioTarget | OutputTarget) => target !== "wav" && target !== "flac" && target !== "aiff";

/** Output format, bitrate and edits for one file. */
export function planFile(s: AudioSettings, from: FormatId | null): { target: AudioTarget; bitrate: AudioBitrate; edit: AudioEdit } {
  const target = s.target === "same" ? sameTarget(from) : s.target;
  const edit: AudioEdit = {};
  if (s.open.includes("trim") && s.trim) {
    edit.trim = s.trim.range;
    edit.fadeIn = s.trim.fadeIn ? FADE_SECONDS : 0;
    edit.fadeOut = s.trim.fadeOut ? FADE_SECONDS : 0;
  }
  if (s.open.includes("adjust")) {
    if (s.channels !== "original") edit.channels = Number(s.channels) as 1 | 2;
    // Opus always runs at 48 kHz; MP3 with "original" gets 44.1 kHz from the encoder plan.
    const rate = shownRate(target, s.rate);
    if (target !== "ogg" && rate !== "original") edit.sampleRate = Number(rate);
  }
  if (s.open.includes("normalize")) edit.normalize = s.normalize;
  return { target, bitrate: target === "ogg" ? (Math.min(s.bitrate, 256) as AudioBitrate) : s.bitrate, edit };
}
