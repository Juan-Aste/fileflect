// ffprobe/ffmpeg helpers of the bench (phase 21.2c4). They are the independent validators for audio and video:
// the system's ffmpeg, not the mediabunny/WebCodecs code the site uses.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface MediaInfo {
  format: string;
  video?: string;
  audio?: string;
  width?: number;
  height?: number;
  /** Size as shown (after the rotation metadata), e.g. "320x240". */
  display?: string;
  sampleRate?: number;
  channels?: number;
  duration: number;
  frames?: number;
  /** What `ffmpeg -v error` printed while decoding everything (empty = clean). */
  decodeErrors: string;
}

export const have = (() => {
  try {
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

export function writeTemp(bytes: Uint8Array, name: string): string {
  const file = join(mkdtempSync(join(tmpdir(), "eval-media-")), name.replace(/[^\w.-]/g, "_"));
  writeFileSync(file, bytes);
  return file;
}

/** Probes a file (null when ffprobe cannot read it at all). */
export function probeFile(file: string): MediaInfo | null {
  let info;
  try {
    info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));
  } catch {
    return null;
  }
  const v = info.streams?.find((s: { codec_type: string }) => s.codec_type === "video");
  const a = info.streams?.find((s: { codec_type: string }) => s.codec_type === "audio");
  const rotation = Math.abs(Number(v?.side_data_list?.find((d: { rotation?: number }) => d.rotation !== undefined)?.rotation ?? 0)) % 180;
  const dec = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const duration = Number(info.format?.duration ?? v?.duration ?? a?.duration ?? 0);
  return {
    format: info.format?.format_name ?? "?",
    video: v?.codec_name,
    audio: a?.codec_name,
    width: v?.width,
    height: v?.height,
    display: v ? (rotation === 90 ? `${v.height}x${v.width}` : `${v.width}x${v.height}`) : undefined,
    sampleRate: a ? Number(a.sample_rate) : undefined,
    channels: a?.channels,
    duration: Number.isFinite(duration) ? duration : 0,
    frames: v?.nb_frames ? Number(v.nb_frames) : undefined,
    decodeErrors: (dec.stderr ?? "").trim().split("\n")[0]?.slice(0, 120) ?? "",
  };
}

export const probeBytes = (bytes: Uint8Array, name: string) => probeFile(writeTemp(bytes, name));

/** Mean and max level in dBFS (ffmpeg volumedetect). */
export function volume(bytes: Uint8Array, name: string): { mean: number; max: number } | null {
  const file = writeTemp(bytes, name);
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr ?? "";
  const read = (key: string) => Number(new RegExp(`${key}: (-?[\\d.]+) dB`).exec(log)?.[1]);
  const mean = read("mean_volume");
  const max = read("max_volume");
  return Number.isFinite(mean) && Number.isFinite(max) ? { mean, max } : null;
}

/** Generates a file with ffmpeg (the large fixtures; never committed). */
export function generate(name: string, args: string[]): Uint8Array {
  const file = join(mkdtempSync(join(tmpdir(), "eval-gen-")), name);
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args, file], { stdio: "inherit" });
  return new Uint8Array(execFileSync("cat", [file], { maxBuffer: 1024 * 1024 * 1024 }));
}

/** m:ss.s as the trim fields expect it. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
