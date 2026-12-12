// Video converter targets and how each one picks its codecs. No mediabunny
// import (types only): the page and the tests read these without the engine.
import type { AudioCodec, VideoCodec } from "mediabunny";

export const videoTargets = ["mp4", "webm", "mov", "mkv"] as const;
export type VideoTarget = (typeof videoTargets)[number];

/** Input and output are kept in memory, and the browser decodes and encodes every frame. */
export const MAX_VIDEO_SECONDS = 2 * 60 * 60;

interface TargetCodecs {
  /** Source codecs copied as they are (no quality loss, much faster). */
  copyVideo: readonly VideoCodec[];
  /** Encoders tried in order when the video must be re-encoded. */
  encodeVideo: readonly VideoCodec[];
  copyAudio: readonly AudioCodec[];
  encodeAudio: AudioCodec;
}

// MP4 is chosen to play everywhere: only H.264/HEVC are copied, the rest is
// encoded to H.264, or to VP9/AV1 when the browser has no H.264 encoder
// (Chromium without proprietary codecs): modern browsers and Android play
// them; the page says so. MOV is for Apple software, which only plays
// H.264/HEVC in it, so it has no fallback. WebM only holds VP8/VP9/AV1 with Opus/Vorbis.
const targetCodecs: Record<VideoTarget, TargetCodecs> = {
  mp4: { copyVideo: ["avc", "hevc"], encodeVideo: ["avc", "vp9", "av1"], copyAudio: ["aac", "mp3"], encodeAudio: "aac" },
  mov: { copyVideo: ["avc", "hevc", "prores"], encodeVideo: ["avc"], copyAudio: ["aac", "mp3"], encodeAudio: "aac" },
  webm: { copyVideo: ["vp9", "vp8", "av1"], encodeVideo: ["vp9", "vp8", "av1"], copyAudio: ["opus", "vorbis"], encodeAudio: "opus" },
  mkv: { copyVideo: ["avc", "hevc", "vp9", "vp8", "av1"], encodeVideo: ["avc", "vp9", "av1"], copyAudio: ["aac", "mp3", "opus", "vorbis", "flac"], encodeAudio: "opus" },
};

export interface VideoPlan {
  /** Output video codec; equal to the source codec when the packets are copied. */
  video: VideoCodec;
  copyVideo: boolean;
  audio?: AudioCodec;
  copyAudio: boolean;
}

/**
 * Codecs for a conversion: copy each track when the target container takes its
 * codec, else the first encoder this browser has (`encodable`); null when no
 * video encoder fits (the error says which browser to use).
 */
export function videoPlan(
  target: VideoTarget,
  source: { video: VideoCodec | null; audio: AudioCodec | null },
  encodable: (codec: VideoCodec) => boolean,
  /** The picture changes (compression, size...): the video is always encoded. */
  reencode = false,
  /** The sound changes too (speed): the audio is always encoded. */
  reencodeAudio = false,
): VideoPlan | null {
  const c = targetCodecs[target];
  const copyVideo = !reencode && source.video !== null && c.copyVideo.includes(source.video);
  const video = copyVideo ? source.video : c.encodeVideo.find(encodable);
  if (!video) return null;
  const copyAudio = !reencodeAudio && source.audio !== null && c.copyAudio.includes(source.audio);
  return { video, copyVideo, copyAudio, ...(source.audio === null ? {} : { audio: copyAudio ? source.audio : c.encodeAudio }) };
}

/** Video encoders a target may need, in the order they are tried. */
export const encodersFor = (target: VideoTarget): readonly VideoCodec[] => targetCodecs[target].encodeVideo;

export const videoExtension: Record<VideoTarget, string> = { mp4: "mp4", webm: "webm", mov: "mov", mkv: "mkv" };
export const videoMime: Record<VideoTarget, string> = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska" };

/** "Compress video" levels, mapped to mediabunny's quality presets (bitrate by resolution and codec). */
export const videoQualities = ["high", "medium", "low"] as const;
export type VideoQuality = (typeof videoQualities)[number];

/**
 * Bitrate (bits/s) mediabunny's quality presets give a video encoder: 3 Mbps at 1080p scaled by pixels
 * and by the codec's efficiency, times a factor per level (0.75, 0.5 and 0.25 on its 0-1 scale).
 * Mirrors mediabunny 1.62 so a source-based cap can be compared with it. (mediabunny may encode a level by
 * quantizer instead and use this figure only as an estimate; giving an explicit bitrate switches to bitrate control.)
 */
const presetFactor: Record<VideoQuality, number> = { high: 0.3 * Math.exp(2.5538 * 0.75), medium: 0.3 * Math.exp(2.5538 * 0.5), low: 0.3 * Math.exp(2.5538 * 0.25) };
const codecEfficiency: Partial<Record<VideoCodec, number>> = { avc: 1, hevc: 0.6, vp9: 0.6, av1: 0.4, vp8: 1.2 };
export function presetVideoBitrate(codec: VideoCodec, width: number, height: number, quality: VideoQuality): number {
  const scale = Math.pow((width * height) / (1920 * 1080), 0.95);
  return Math.ceil((3_000_000 * scale * (codecEfficiency[codec] ?? 1) * presetFactor[quality]) / 1000) * 1000;
}

/** Share of the source's bitrate (per pixel) each "Compress video" level may use at most. */
const sourceShare: Record<VideoQuality, number> = { high: 0.8, medium: 0.5, low: 0.3 };
const MIN_VIDEO_BITRATE = 150_000;

/**
 * Bitrate cap for "Compress video": the preset's bitrate, but never more than a share of what the source
 * already uses (scaled by the change in pixels), so an already-small video isn't re-encoded bigger.
 * Returns undefined when the preset is already lower (or the source bitrate is unknown): keep the preset.
 */
export function cappedVideoBitrate(
  codec: VideoCodec,
  sourceCodec: VideoCodec | null,
  quality: VideoQuality,
  source: { width: number; height: number; bitrate: number },
  output: { width: number; height: number },
): number | undefined {
  if (!(source.bitrate > 0) || source.width <= 0 || source.height <= 0) return undefined;
  const preset = presetVideoBitrate(codec, output.width, output.height, quality);
  // A more efficient source codec needs more bits in a less efficient output codec (and the reverse).
  const codecRatio = (codecEfficiency[codec] ?? 1) / (codecEfficiency[sourceCodec ?? codec] ?? 1);
  const cap = Math.max(MIN_VIDEO_BITRATE, Math.round((sourceShare[quality] * source.bitrate * codecRatio * (output.width * output.height)) / (source.width * source.height) / 1000) * 1000);
  return cap < preset ? cap : undefined;
}

/** Resolutions offered by "Compress video": the shorter side, so vertical phone videos count too. */
export const videoResolutions = [1080, 720, 480, 360] as const;

/**
 * Output size so the shorter side is at most `maxShortSide` (never enlarged),
 * keeping the aspect ratio with even dimensions (what H.264/VP9 encoders need).
 */
export function scaledSize(width: number, height: number, maxShortSide?: number): { width: number; height: number } {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const scale = maxShortSide ? Math.min(1, maxShortSide / Math.min(width, height)) : 1;
  return { width: even(width * scale), height: even(height * scale) };
}

/** "Video to GIF": widths and frame rates offered, and the frame cap (each frame is a full image in memory). */
export const gifWidths = [240, 320, 480, 640] as const;
export const gifFrameRates = [5, 10, 15] as const;
export const MAX_GIF_FRAMES = 300;

/** Times (seconds) of the frames of a GIF of `range` at `fps`; null when it would exceed the frame cap. */
export function gifFrameTimes(range: { start: number; end: number }, fps: number): number[] | null {
  const count = Math.max(1, Math.round((range.end - range.start) * fps));
  if (count > MAX_GIF_FRAMES) return null;
  return Array.from({ length: count }, (_, i) => range.start + i / fps);
}

/** GIF size for a video `width`×`height` shown at most `maxWidth` wide (never enlarged). */
export function gifSize(width: number, height: number, maxWidth: number) {
  const scale = Math.min(1, maxWidth / width);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}


/** "Change video speed": factors offered (each one keeps 48 kHz / speed a whole sample rate). */
export const videoSpeeds = [0.25, 0.5, 0.75, 1.25, 1.5, 2, 3, 4] as const;
export type VideoSpeed = (typeof videoSpeeds)[number];

/** Sample rate of the sped-up audio; the source is resampled to `SPEED_AUDIO_RATE / speed` first and then relabelled. */
export const SPEED_AUDIO_RATE = 48_000;

/** Frame rates above this are thinned when speeding up (a 60 fps video at 4× would be 240 fps). */
export const MAX_SPEED_FPS = 60;

/**
 * Input frame rate to resample to before scaling the timestamps by `speed`, so
 * the result has at most MAX_SPEED_FPS; undefined when the source is slow enough.
 */
export function speedFrameRate(sourceFps: number, speed: number): number | undefined {
  return sourceFps * speed > MAX_SPEED_FPS ? MAX_SPEED_FPS / speed : undefined;
}

/** "Join videos": the result takes the first video's size, its shorter side at most this; the sound is 48 kHz stereo. */
export const MAX_JOIN_SHORT_SIDE = 1080;
export const JOIN_AUDIO_RATE = 48_000;
