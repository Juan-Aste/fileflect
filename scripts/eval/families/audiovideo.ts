// Audio and video families in the browser (phase 21.2c4): the 5 audio tools (convert, trim, adjust, normalize, join)
// and the 7 video tools (convert, extract audio, compress, trim, video to GIF, change speed, join).
// «Transcribir audio» is not here: it is the Whisper model family (OCR/AI bench, 21.3d reads it from docs).
// The pages run mediabunny + WebCodecs (no ffmpeg.wasm for these); validators are the system's ffmpeg/ffprobe.
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { collect, pick, type BrowserCase, type Driven, type Output } from "../browser";
import { SHARED, fromRepo } from "../fixtures";
import type { EvalFixture, Validation } from "../lib";
import { clock, generate, have, probeBytes, probeFile, volume, writeTemp, type MediaInfo } from "../media";

const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));
const common = (name: string, note: string) => fromRepo("common", name, note, join(SHARED, name));
const rare = (name: string, note: string) => fromRepo("rare", name, note, join(SHARED, name));
const gen = (kind: EvalFixture["kind"], name: string, note: string, bytes: Uint8Array): EvalFixture => ({ kind, name, note, bytes, source: "generated" });
const empty = (name: string) => gen("broken", name, "archivo de 0 bytes", new Uint8Array(0));

const probeOf = new Map<string, MediaInfo | null>();
/** Probe of the fixture (cached), to compare with the output. */
function input(f: EvalFixture): MediaInfo | null {
  if (!probeOf.has(f.name)) probeOf.set(f.name, f.bytes.length ? probeFile(writeTemp(f.bytes, f.name)) : null);
  return probeOf.get(f.name)!;
}

// ---------------------------------------------------------------- fixtures

export async function audioFixtures(): Promise<EvalFixture[]> {
  return [
    common("audio.wav", "WAV estéreo de 2 s (440 Hz izquierda, 660 Hz derecha)"),
    common("audio.mp3", "el mismo audio en MP3"),
    gen(
      "large",
      "large-10min.wav",
      "WAV estéreo de 10 min a 44,1 kHz (~106 MB), generado con ffmpeg",
      generate("large-10min.wav", ["-f", "lavfi", "-i", "sine=frequency=440:duration=600:sample_rate=44100", "-ac", "2"]),
    ),
    rare("audio.m4a", "M4A (AAC)"),
    rare("audio-24.aif", "AIFF de 24 bits"),
    rare("silence.wav", "WAV de puro silencio (normalizar no tiene qué subir)"),
    corrupt("audio-truncated.m4a", "M4A cortado"),
    corrupt("audio-truncated.aiff", "AIFF cortado"),
    corrupt("not-audio.mp3", "texto con extensión .mp3"),
    empty("empty.wav"),
  ];
}

export async function videoFixtures(): Promise<EvalFixture[]> {
  return [
    common("video.mp4", "MP4 H.264/AAC de 2 s, 320×240 (rojo y luego azul, con sonido)"),
    common("video.webm", "WebM VP9/Opus de 2 s"),
    gen(
      "large",
      "large-1080p-30s.mp4",
      "MP4 H.264/AAC de 1920×1080, 30 s, 30 fps, generado con ffmpeg",
      generate("large-1080p-30s.mp4", [
        "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=30",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=30",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
      ]),
    ),
    rare("video-rotated.mp4", "MP4 con metadato de rotación (se ve vertical)"),
    rare("video-no-audio.webm", "WebM sin pista de audio"),
    rare("video-60fps.webm", "WebM a 60 fps"),
    rare("video.mkv", "MKV VP8/Vorbis"),
    corrupt("video-truncated.mp4", "MP4 cortado"),
    corrupt("not-video.mp4", "texto con extensión .mp4"),
    empty("empty.mp4"),
  ];
}

// ---------------------------------------------------------------- helpers

type Pg = Page;

/** The message the page shows when it rejected the file (an alert inside <main>), if any. */
async function pageAlert(page: Pg): Promise<string | undefined> {
  const alert = page.locator("main [role=alert]:not(:empty)");
  if (await alert.count()) return (await alert.first().innerText()).replace(/\s+/g, " ").trim() || undefined;
  return undefined;
}

/** Presses a button when it exists and is enabled; otherwise returns what the page says. */
export async function go(page: Pg, name: string): Promise<Driven | undefined> {
  const button = page.getByRole("button", { name, exact: true });
  try {
    await button.waitFor({ timeout: 8000 });
  } catch {
    const alert = await pageAlert(page);
    if (alert) return { error: alert };
    const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    return { error: `la página no ofrece el botón «${name}»: ${text.slice(0, 160)}` };
  }
  // The page may still be reading the file (duration, tracks): give it time before saying the button is off.
  for (let i = 0; i < 40 && (await button.isDisabled()); i++) await page.waitForTimeout(500);
  if (await button.isDisabled()) {
    const alert = await pageAlert(page);
    if (alert) return { error: alert };
    const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    return { error: `el botón «${name}» está desactivado: ${text.slice(0, 160)}` };
  }
  await button.click();
  return undefined;
}

/** The trim pages read the duration first: the end field starts empty and then holds the whole length. */
async function waitValue(field: ReturnType<Pg["getByRole"]>) {
  for (let i = 0; i < 240; i++) {
    if ((await field.inputValue()).length) return;
    await field.page().waitForTimeout(250);
  }
}

/** Runs the tool and waits: large files get a long timeout. */
async function run(page: Pg, f: EvalFixture, button: string, extra = 0): Promise<Driven> {
  return (await go(page, button)) ?? collect(page, f.kind === "large" ? 420_000 : 120_000 + extra);
}

const near = (got: number, want: number, tol: number) => Math.abs(got - want) <= tol;

/** Common check: ffprobe reads it, ffmpeg decodes it without errors and it lasts what it should. */
function check(out: Output, want: { duration?: number; tol?: number; audio?: boolean; video?: boolean }, from?: EvalFixture): Validation & { info?: MediaInfo } {
  if (!have) return { valid: false, detail: "no hay ffmpeg/ffprobe para validar" };
  const info = probeBytes(out.bytes, out.name);
  if (!info) return { valid: false, detail: `${out.name}: ffprobe no lo puede leer` };
  const problems: string[] = [];
  if (info.decodeErrors) problems.push(`ffmpeg avisa: ${info.decodeErrors}`);
  if (want.duration !== undefined && !near(info.duration, want.duration, want.tol ?? 0.3)) problems.push(`dura ${info.duration.toFixed(2)} s y debía durar ~${want.duration.toFixed(2)} s`);
  if (want.audio !== undefined && !!info.audio !== want.audio) problems.push(want.audio ? "sin pista de audio" : "tiene audio");
  if (want.video !== undefined && !!info.video !== want.video) problems.push(want.video ? "sin pista de video" : "tiene video");
  const shape = [info.format.split(",")[0], info.video, info.audio, info.display, info.sampleRate ? `${info.sampleRate} Hz` : "", info.channels ? `${info.channels} canal(es)` : ""].filter(Boolean).join(" ");
  const src = from ? input(from) : null;
  const was = src?.audio && info.audio ? ` · original ${src.sampleRate} Hz ${src.channels} canal(es)` : "";
  const mb = (out.bytes.length / 1048576).toFixed(2);
  return { valid: problems.length === 0, detail: `${out.name} (${mb} MB): ${shape}, ${info.duration.toFixed(2)} s${was}${problems.length ? ` — ${problems.join("; ")}` : ""}`, info };
}

const needsMedia = (f: EvalFixture) => f.kind !== "broken" || f.bytes.length > 0;
const dur = (f: EvalFixture) => input(f)?.duration;

// ---------------------------------------------------------------- audio

export const audioConvertCase: BrowserCase = {
  tool: "audio-converter (→ MP3 por defecto)",
  path: "/en/audio-converter",
  async drive(page, f) {
    await pick(page, [f]);
    return run(page, f, "Convert audio");
  },
  async validate(f, [out]) {
    const v = check(out!, { duration: dur(f), tol: Math.max(0.3, (dur(f) ?? 0) * 0.005), audio: true, video: false }, f);
    return v.info && v.info.audio !== "mp3" ? { valid: false, detail: `${v.detail} — no es MP3` } : v;
  },
};

export const audioConvertM4aCase: BrowserCase = {
  tool: "audio-converter (→ M4A AAC)",
  path: "/en/audio-converter",
  applies: (f) => f.kind !== "large" && needsMedia(f),
  async drive(page, f) {
    await pick(page, [f]);
    await page.getByText("M4A (AAC)", { exact: true }).click();
    return run(page, f, "Convert audio");
  },
  async validate(f, [out]) {
    const v = check(out!, { duration: dur(f), tol: 0.4, audio: true }, f);
    return v.info && v.info.audio !== "aac" ? { valid: false, detail: `${v.detail} — no es AAC` } : v;
  },
};

export const audioTrimCase: BrowserCase = {
  tool: "trim-audio (del 25 % al 75 %)",
  path: "/en/trim-audio",
  applies: needsMedia,
  async drive(page, f) {
    await pick(page, [f]);
    const total = dur(f) ?? 0;
    const end = page.getByRole("textbox", { name: "End" });
    try {
      await end.waitFor({ timeout: 20_000 });
      // The page reads the duration first: the end field starts at the whole length.
      await waitValue(end);
    } catch {
      const alert = await pageAlert(page);
      if (alert) return { error: alert };
      const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
      return { error: `la página no muestra los campos de tiempo: ${text.slice(0, 160)}` };
    }
    if (total > 0) {
      await page.getByRole("textbox", { name: "Start" }).fill(clock(total * 0.25));
      await end.fill(clock(total * 0.75));
    }
    return run(page, f, "Trim audio");
  },
  async validate(f, [out]) {
    const total = dur(f) ?? 0;
    return check(out!, { duration: total * 0.5, tol: Math.max(0.3, total * 0.005), audio: true }, f);
  },
};

export const audioAdjustCase: BrowserCase = {
  tool: "adjust-audio (mono, 22,05 kHz)",
  path: "/en/adjust-audio",
  applies: needsMedia,
  async drive(page, f) {
    await pick(page, [f]);
    await page.getByText("Mono", { exact: true }).click();
    await page.getByText("22.05 kHz", { exact: true }).click();
    return run(page, f, "Adjust audio");
  },
  async validate(f, [out]) {
    const v = check(out!, { duration: dur(f), tol: Math.max(0.4, (dur(f) ?? 0) * 0.005), audio: true }, f);
    if (v.info && (v.info.channels !== 1 || v.info.sampleRate !== 22050)) return { valid: false, detail: `${v.detail} — pedimos mono 22050 Hz` };
    return v;
  },
};

export const audioNormalizeCase: BrowserCase = {
  tool: "normalize-audio (nivel de pico)",
  path: "/en/normalize-audio",
  applies: needsMedia,
  async drive(page, f) {
    await pick(page, [f]);
    await page.getByText("Peak level", { exact: true }).click();
    return run(page, f, "Normalize volume");
  },
  async validate(f, [out]) {
    const v = check(out!, { duration: dur(f), tol: Math.max(0.4, (dur(f) ?? 0) * 0.005), audio: true }, f);
    const level = volume(out!.bytes, out!.name);
    const before = f.bytes.length ? volume(f.bytes, f.name) : null;
    const note = level ? ` Pico ${before ? `${before.max} → ` : ""}${level.max} dB.` : "";
    // A silent file has nothing to raise: its peak stays at the floor and that is not a failure.
    const silent = before !== null && before.max < -80;
    return { valid: v.valid && (silent || (level !== null && level.max > -3)), detail: `${v.detail}.${note}` };
  },
};

export const audioJoinCase: BrowserCase = {
  tool: "join-audio (+ audio.mp3)",
  path: "/en/join-audio",
  applies: (f) => f.kind !== "large",
  async drive(page, f) {
    const second = common("audio.mp3", "segundo archivo");
    await pick(page, [f, second]);
    return run(page, f, "Join audio");
  },
  async validate(f, [out]) {
    const want = (dur(f) ?? 0) + (input(common("audio.mp3", ""))?.duration ?? 0);
    const v = check(out!, { audio: true }, f);
    const got = v.info?.duration ?? 0;
    // The page adds a silence between files by default: the result must be at least the sum.
    return { valid: v.valid && got >= want - 0.3 && got <= want + 6, detail: `${v.detail} (suma de las partes ${want.toFixed(2)} s)` };
  },
};

export const audioCases = [audioConvertCase, audioConvertM4aCase, audioTrimCase, audioAdjustCase, audioNormalizeCase, audioJoinCase];

// ---------------------------------------------------------------- video

export const videoConvertCase: BrowserCase = {
  tool: "video-converter (→ MP4 por defecto)",
  path: "/en/video-converter",
  async drive(page, f) {
    await pick(page, [f]);
    return run(page, f, "Convert video");
  },
  async validate(f, [out]) {
    const src = input(f);
    const v = check(out!, { duration: src?.duration, tol: Math.max(0.4, (src?.duration ?? 0) * 0.01), video: true }, f);
    if (v.info && src?.display && v.info.display !== src.display) return { valid: false, detail: `${v.detail} — el original se ve ${src.display}` };
    return v;
  },
};

export const videoExtractCase: BrowserCase = {
  tool: "extract-audio-from-video (por defecto)",
  path: "/en/extract-audio-from-video",
  async drive(page, f) {
    await pick(page, [f]);
    return run(page, f, "Extract audio");
  },
  async validate(f, [out]) {
    const src = input(f);
    return check(out!, { duration: src?.duration, tol: Math.max(0.4, (src?.duration ?? 0) * 0.01), audio: true, video: false }, f);
  },
};

export const videoCompressCase: BrowserCase = {
  tool: "compress-video (por defecto)",
  path: "/en/compress-video",
  async drive(page, f) {
    await pick(page, [f]);
    return run(page, f, "Compress video");
  },
  async validate(f, [out]) {
    const src = input(f);
    const v = check(out!, { duration: src?.duration, tol: Math.max(0.4, (src?.duration ?? 0) * 0.01), video: true }, f);
    const pct = f.bytes.length ? Math.round((1 - out!.bytes.length / f.bytes.length) * 100) : 0;
    return { ...v, detail: `${v.detail}. Tamaño ${pct >= 0 ? "−" : "+"}${Math.abs(pct)} % respecto del original` };
  },
};

export const videoTrimCase: BrowserCase = {
  tool: "trim-video (del 25 % al 75 %, exacto)",
  path: "/en/trim-video",
  async drive(page, f) {
    await pick(page, [f]);
    const total = dur(f) ?? 0;
    const end = page.getByRole("textbox", { name: "End" });
    try {
      await end.waitFor({ timeout: 20_000 });
      await waitValue(end);
    } catch {
      const alert = await pageAlert(page);
      if (alert) return { error: alert };
      const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
      return { error: `la página no muestra los campos de tiempo: ${text.slice(0, 160)}` };
    }
    if (total > 0) {
      await page.getByRole("textbox", { name: "Start" }).fill(clock(total * 0.25));
      await end.fill(clock(total * 0.75));
    }
    return run(page, f, "Trim video");
  },
  async validate(f, [out]) {
    const total = dur(f) ?? 0;
    return check(out!, { duration: total * 0.5, tol: Math.max(0.4, total * 0.01), video: true }, f);
  },
};

export const videoGifCase: BrowserCase = {
  tool: "video-to-gif (por defecto)",
  path: "/en/video-to-gif",
  async drive(page, f) {
    await pick(page, [f]);
    return run(page, f, "Create GIF");
  },
  async validate(f, [out]) {
    const v = check(out!, { video: true }, f);
    const isGif = out!.bytes.length > 6 && new TextDecoder().decode(out!.bytes.subarray(0, 6)).startsWith("GIF8");
    const src = input(f);
    return { valid: v.valid && isGif, detail: `${v.detail}${isGif ? "" : " — no empieza con GIF8"}${src ? ` (video de ${src.duration.toFixed(1)} s)` : ""}` };
  },
};

export const videoSpeedCase: BrowserCase = {
  tool: "change-video-speed (2× por defecto)",
  path: "/en/change-video-speed",
  async drive(page, f) {
    await pick(page, [f]);
    return run(page, f, "Change speed");
  },
  async validate(f, [out]) {
    const src = input(f);
    const want = (src?.duration ?? 0) / 2;
    return check(out!, { duration: want, tol: Math.max(0.4, want * 0.02), video: true }, f);
  },
};

export const videoJoinCase: BrowserCase = {
  tool: "join-videos (+ video.webm)",
  path: "/en/join-videos",
  async drive(page, f) {
    await pick(page, [f, common("video.webm", "segundo archivo")]);
    return run(page, f, "Join videos");
  },
  async validate(f, [out]) {
    const want = (input(f)?.duration ?? 0) + (input(common("video.webm", ""))?.duration ?? 0);
    return check(out!, { duration: want, tol: Math.max(0.5, want * 0.01), video: true }, f);
  },
};

export const videoCases = [videoConvertCase, videoExtractCase, videoCompressCase, videoTrimCase, videoGifCase, videoSpeedCase, videoJoinCase];

// ---------------------------------------------------------------- old formats (ffmpeg.wasm fallback, phase 22.14)

const PICTURE = ["-f", "lavfi", "-i", "testsrc2=size=320x240:rate=25:duration=6"];
const SOUND = ["-f", "lavfi", "-i", "sine=frequency=440:duration=6:sample_rate=44100"];

/** Old-format inputs, generated with the system's ffmpeg (never committed). The page falls back to ffmpeg.wasm for them. */
export async function legacyFixtures(): Promise<EvalFixture[]> {
  const video = (name: string, note: string, args: string[]) => gen("rare", name, note, generate(name, [...PICTURE, ...SOUND, ...args, "-shortest"]));
  return [
    video("video.wmv", "WMV (WMV2 + WMA) de 6 s, 320×240", ["-c:v", "wmv2", "-b:v", "1M", "-c:a", "wmav2", "-b:a", "128k", "-f", "asf"]),
    video("video.mpg", "MPEG-1 + MP2 de 6 s, 320×240", ["-c:v", "mpeg1video", "-b:v", "1M", "-c:a", "mp2", "-b:a", "128k", "-f", "mpeg"]),
    video("video.avi", "AVI (MPEG-4 + MP3) de 6 s, 320×240", ["-c:v", "mpeg4", "-q:v", "3", "-c:a", "libmp3lame", "-b:a", "128k", "-f", "avi"]),
    video("video.flv", "FLV (Sorenson + MP3) de 6 s, 320×240", ["-c:v", "flv", "-b:v", "1M", "-c:a", "libmp3lame", "-b:a", "128k", "-ar", "44100", "-f", "flv"]),
    gen("rare", "video.3gp", "3GP (H.263 + AAC) de 6 s, 176×144", generate("video.3gp", [
      "-f", "lavfi", "-i", "testsrc2=size=176x144:rate=15:duration=6", ...SOUND, "-c:v", "h263", "-b:v", "300k", "-c:a", "aac", "-ar", "22050", "-ac", "1", "-b:a", "48k", "-shortest", "-f", "3gp",
    ])),
    gen("rare", "audio.wma", "WMA (WMA v2) estéreo de 6 s", generate("audio.wma", [...SOUND, "-c:a", "wmav2", "-b:a", "128k", "-ac", "2", "-f", "asf"])),
    gen(
      "large",
      "large-720p-60s.avi",
      "AVI MPEG-4/MP3 de 1280×720, 60 s, 30 fps, generado con ffmpeg",
      generate("large-720p-60s.avi", [
        "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=60", "-f", "lavfi", "-i", "sine=frequency=440:duration=60:sample_rate=44100",
        "-c:v", "mpeg4", "-q:v", "4", "-c:a", "libmp3lame", "-b:a", "128k", "-shortest", "-f", "avi",
      ]),
    ),
    gen("broken", "not-video.wmv", "texto con extensión .wmv", new TextEncoder().encode("esto no es un video de Windows Media\n".repeat(40))),
  ];
}

const isAudioOnly = (f: EvalFixture) => f.name.endsWith(".wma");
async function legacyRun(page: Pg, f: EvalFixture, button: string): Promise<Driven> {
  // ffmpeg.wasm runs on one thread: long timeouts (the large file gets 15 min).
  return (await go(page, button)) ?? collect(page, f.kind === "large" ? 900_000 : 240_000);
}

export const legacyVideoConvertCase: BrowserCase = {
  tool: "video-converter formatos viejos (→ MP4)",
  path: "/en/video-converter",
  applies: (f) => !isAudioOnly(f),
  async drive(page, f) {
    await pick(page, [f]);
    return legacyRun(page, f, "Convert video");
  },
  async validate(f, [out]) {
    const src = input(f);
    const v = check(out!, { duration: src?.duration, tol: Math.max(0.5, (src?.duration ?? 0) * 0.02), video: true, audio: src?.audio ? true : undefined }, f);
    if (v.info && src?.display && v.info.display !== src.display) return { valid: false, detail: `${v.detail} — el original se ve ${src.display}` };
    return v;
  },
};

export const legacyExtractAudioCase: BrowserCase = {
  tool: "extract-audio-from-video formatos viejos (por defecto)",
  path: "/en/extract-audio-from-video",
  applies: (f) => !isAudioOnly(f) && f.kind !== "large",
  async drive(page, f) {
    await pick(page, [f]);
    return legacyRun(page, f, "Extract audio");
  },
  async validate(f, [out]) {
    const src = input(f);
    return check(out!, { duration: src?.duration, tol: Math.max(0.5, (src?.duration ?? 0) * 0.02), audio: true, video: false }, f);
  },
};

export const legacyExtractMp3Case: BrowserCase = {
  tool: "extract-audio-from-video formatos viejos (→ MP3)",
  path: "/en/extract-audio-from-video",
  applies: (f) => !isAudioOnly(f) && f.kind !== "large",
  async drive(page, f) {
    await pick(page, [f]);
    await page.getByText("MP3", { exact: true }).click();
    return legacyRun(page, f, "Extract audio");
  },
  async validate(f, [out]) {
    const src = input(f);
    const v = check(out!, { duration: src?.duration, tol: Math.max(0.5, (src?.duration ?? 0) * 0.02), audio: true, video: false }, f);
    return v.info && v.info.audio !== "mp3" ? { valid: false, detail: `${v.detail} — no es MP3` } : v;
  },
};

export const legacyAudioConvertCase: BrowserCase = {
  tool: "audio-converter formatos viejos (→ MP3)",
  path: "/en/audio-converter",
  applies: (f) => isAudioOnly(f),
  async drive(page, f) {
    await pick(page, [f]);
    return legacyRun(page, f, "Convert audio");
  },
  async validate(f, [out]) {
    const v = check(out!, { duration: dur(f), tol: 0.5, audio: true, video: false }, f);
    return v.info && v.info.audio !== "mp3" ? { valid: false, detail: `${v.detail} — no es MP3` } : v;
  },
};

export const legacyVideoTrimCase: BrowserCase = {
  tool: "trim-video formatos viejos (del 25 % al 75 %)",
  path: "/en/trim-video",
  applies: (f) => !isAudioOnly(f) && f.kind !== "large" && f.kind !== "broken" && /\.(wmv|avi)$/.test(f.name),
  async drive(page, f) {
    await pick(page, [f]);
    const total = dur(f) ?? 0;
    const end = page.getByRole("textbox", { name: "End" });
    try {
      await end.waitFor({ timeout: 60_000 });
      await waitValue(end);
    } catch {
      const alert = await pageAlert(page);
      return { error: alert ?? "la página no muestra los campos de tiempo" };
    }
    await page.getByRole("textbox", { name: "Start" }).fill(clock(total * 0.25));
    await end.fill(clock(total * 0.75));
    return legacyRun(page, f, "Trim video");
  },
  async validate(f, [out]) {
    const total = dur(f) ?? 0;
    return check(out!, { duration: total * 0.5, tol: Math.max(0.6, total * 0.03), video: true }, f);
  },
};

export const legacyCases = [legacyVideoConvertCase, legacyExtractAudioCase, legacyExtractMp3Case, legacyAudioConvertCase, legacyVideoTrimCase];
