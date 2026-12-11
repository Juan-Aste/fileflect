// Audio converter: outputs are checked with the system's ffprobe/ffmpeg
// (independent of mediabunny and of the browser): container, codec, sample
// rate, channels, duration, and that each channel still carries its tone
// (left 440 Hz, right 660 Hz, measured by zero crossings).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tools } from "../../src/config/tools";
import { locales } from "../../src/i18n/routing";
import { axeViolations } from "./axe";
import { expect, fileOf, openWithFiles, runTool, test, toolAlert, unzipEntries, waitForResult } from "./support";

const hasFfmpeg = (() => {
  try {
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

interface Probe {
  format: string;
  codec: string;
  sampleRate: number;
  channels: number;
  duration: number;
  bitrate: number;
  /** Tone of each channel in Hz. */
  tones: number[];
}

/** Interleaved 16-bit stereo samples at 44.1 kHz, decoded by ffmpeg. */
function decode(file: string): Int16Array {
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "s16le", "-ac", "2", "-ar", "44100", "-"], { maxBuffer: 64 * 1024 * 1024 });
  return new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
}

function probe(buf: Buffer, name: string): Probe & { samples: Int16Array } {
  const file = join(mkdtempSync(join(tmpdir(), "audio-")), name);
  writeFileSync(file, buf);
  const info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }));
  const stream = info.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
  const samples = decode(file);
  const frames = samples.length / 2;
  // Skip the encoders' start-up and tail; count sign changes in the middle second.
  const from = Math.floor(frames * 0.25);
  const to = Math.floor(frames * 0.75);
  const tones = [0, 1].map((ch) => {
    let crossings = 0;
    for (let i = from + 1; i < to; i++) if (samples[i * 2 + ch]! >= 0 !== samples[(i - 1) * 2 + ch]! >= 0) crossings++;
    return Math.round(crossings / 2 / ((to - from) / 44100));
  });
  return {
    format: info.format.format_name,
    codec: stream.codec_name,
    sampleRate: Number(stream.sample_rate),
    channels: stream.channels,
    duration: Number(info.format.duration),
    bitrate: Number(info.format.bit_rate),
    tones,
    samples,
  };
}

/** ffmpeg's volumedetect: mean and max level in dBFS. */
function volume(buf: Buffer, name: string) {
  const file = join(mkdtempSync(join(tmpdir(), "audio-")), name);
  writeFileSync(file, buf);
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const read = (key: string) => Number(new RegExp(`${key}: (-?[\\d.]+) dB`).exec(log)![1]);
  return { mean: read("mean_volume"), max: read("max_volume") };
}

/** Tone in Hz of one channel between two times (zero crossings). */
function toneAt(samples: Int16Array, channel: 0 | 1, from: number, to: number) {
  let crossings = 0;
  for (let i = Math.floor(from * 44100) + 1; i < Math.floor(to * 44100); i++) if (samples[i * 2 + channel]! >= 0 !== samples[(i - 1) * 2 + channel]! >= 0) crossings++;
  return Math.round(crossings / 2 / (to - from));
}

/** Root mean square of the left channel between two times, in seconds. */
function rms(samples: Int16Array, from: number, to: number) {
  let sum = 0;
  const a = Math.floor(from * 44100);
  const b = Math.floor(to * 44100);
  for (let i = a; i < b; i++) sum += samples[i * 2]! ** 2;
  return Math.sqrt(sum / (b - a));
}

const expectTones = (p: Probe) => {
  expect(Math.abs(p.tones[0]! - 440), `left ${p.tones[0]} Hz`).toBeLessThan(15);
  expect(Math.abs(p.tones[1]! - 660), `right ${p.tones[1]} Hz`).toBeLessThan(15);
};

test.afterEach(({ serverCalls }) => {
  expect(serverCalls, "the audio converter must not call the server").toEqual([]);
});

test.describe("tool: audio-converter", () => {
  test.skip(!hasFfmpeg, "needs ffmpeg/ffprobe to check the output");

  test("WAV, FLAC, OGG Vorbis, Opus, WebM and MP3 → MP3 at 192 kbps, both channels intact", async ({ page }) => {
    const inputs = ["audio.wav", "audio.flac", "audio.ogg", "audio.opus", "audio.webm", "audio.mp3"];
    await openWithFiles(page, "/es/convertir-audio", inputs);
    await page.getByRole("button", { name: "Convertir audio", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(6, { timeout: 60_000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Descargar todo/ }).click()]);
    const entries = unzipEntries(readFileSync((await download.path())!));
    expect(entries.map((e) => e.name).sort()).toEqual(["audio (1).mp3", "audio (2).mp3", "audio (3).mp3", "audio (4).mp3", "audio (5).mp3", "audio.mp3"]);
    for (const entry of entries) {
      const p = probe(entry.data, entry.name);
      expect(p, entry.name).toMatchObject({ format: "mp3", codec: "mp3", sampleRate: 44100, channels: 2 });
      expect(Math.abs(p.duration - 2), `${entry.name} lasts ${p.duration} s`).toBeLessThan(0.15);
      expect(Math.abs(p.bitrate - 192_000), `${entry.name} at ${p.bitrate} bps`).toBeLessThan(20_000);
      expectTones(p);
    }
  });

  test("the original and the result get a player before the download; several files get one per result", { tag: "@xb" }, async ({ page }) => {
    await openWithFiles(page, "/en/audio-converter", ["audio.wav"]);
    const out = fileOf(await runTool(page, "Convert audio"));
    expect(out.name).toBe("audio.mp3");
    await expect(page.locator("main figure", { hasText: "Original" }).locator("audio")).toHaveCount(1);
    await expect(page.locator("main audio")).toHaveCount(2);
    await expect(page.locator("main figure", { hasText: "Result" }).locator("audio")).toHaveCount(1);
    await expect(page.locator("main audio").first()).toHaveAttribute("aria-label", "Original");
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page.locator("main audio")).toHaveCount(0);
    await openWithFiles(page, "/en/audio-converter", ["audio.wav", "audio.flac"]);
    await page.getByRole("button", { name: "Convert audio", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(2, { timeout: 60_000 });
    // Two results, no single original: one player each, named after the file.
    await expect(page.locator("main audio")).toHaveCount(2);
    await expect(page.locator("main figure figcaption").first()).toHaveText("audio.mp3");
  });

  test("MP3 → WAV, FLAC, OGG (Opus) and M4A (AAC)", { tag: "@xb" }, async ({ page }) => {
    // FLAC in WebKit is the regression test of bug B-03 (docs/bug-audit.md).
    await openWithFiles(page, "/en/audio-converter", ["audio.mp3"]);
    const expected = [
      { label: "WAV (lossless)", ext: "wav", format: "wav", codec: "pcm_s16le", sampleRate: 22050 },
      { label: "FLAC (lossless)", ext: "flac", format: "flac", codec: "flac", sampleRate: 22050 },
      { label: "OGG (Opus)", ext: "ogg", format: "ogg", codec: "opus", sampleRate: 48000 },
      { label: "M4A (AAC)", ext: "m4a", format: "mov,mp4,m4a,3gp,3g2,mj2", codec: "aac", sampleRate: 22050 },
    ];
    for (const { label, ext, format, codec, sampleRate } of expected) {
      await page.getByText(label, { exact: true }).click();
      const out = fileOf(await runTool(page, "Convert audio"));
      expect(out.name).toBe(`audio.${ext}`);
      const p = probe(out.buf, out.name);
      expect(p, label).toMatchObject({ format, codec, sampleRate, channels: 2 });
      expect(Math.abs(p.duration - 2), `${label} lasts ${p.duration} s`).toBeLessThan(0.15);
      expectTones(p);
      await page.getByRole("button", { name: "Start over" }).click();
      await page.locator('input[type="file"]').first().setInputFiles(join(__dirname, "../fixtures/audio.mp3"));
    }
  });

  test("AIFF, 24-bit AIFF and AIFF-C (sowt) → MP3; MP3 → AIFF", async ({ page }) => {
    await openWithFiles(page, "/en/audio-converter", ["audio.aiff", "audio-24.aif", "audio.aifc"]);
    await page.getByRole("button", { name: "Convert audio", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(3, { timeout: 60_000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download all/ }).click()]);
    const entries = unzipEntries(readFileSync((await download.path())!));
    expect(entries.map((e) => e.name).sort()).toEqual(["audio (1).mp3", "audio-24.mp3", "audio.mp3"]);
    for (const entry of entries) {
      const p = probe(entry.data, entry.name);
      expect(p, entry.name).toMatchObject({ format: "mp3", codec: "mp3", sampleRate: 44100, channels: 2 });
      // audio-24.aif lasts 1 s, the others 2 s.
      const seconds = entry.name === "audio-24.mp3" ? 1 : 2;
      expect(Math.abs(p.duration - seconds), `${entry.name} lasts ${p.duration} s`).toBeLessThan(0.15);
      expectTones(p);
    }

    await page.getByRole("button", { name: "Start over" }).click();
    await page.locator('input[type="file"]').first().setInputFiles(join(__dirname, "../fixtures/audio.mp3"));
    await page.getByText("AIFF (lossless)", { exact: true }).click();
    const out = fileOf(await runTool(page, "Convert audio"));
    expect(out.name).toBe("audio.aiff");
    expect(out.buf.subarray(0, 4).toString("latin1") + out.buf.subarray(8, 12).toString("latin1")).toBe("FORMAIFF");
    const p = probe(out.buf, out.name);
    expect(p).toMatchObject({ format: "aiff", codec: "pcm_s16be", sampleRate: 22050, channels: 2 });
    expect(Math.abs(p.duration - 2), `lasts ${p.duration} s`).toBeLessThan(0.15);
    expectTones(p);
  });

  test("a cut AIFF and a compressed (μ-law) AIFF-C fail with clear messages", async ({ page }) => {
    await openWithFiles(page, "/en/audio-converter", ["corrupt/audio-truncated.aiff", "corrupt/audio-ulaw.aifc", "audio.aiff"]);
    await page.getByRole("button", { name: "Convert audio", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(1, { timeout: 60_000 });
    const main = page.locator("main");
    await expect(main).toContainText("damaged or incomplete");
    await expect(main).toContainText("can't be converted this way");
    await expect(page.locator("main li a[download]")).toHaveAttribute("download", "audio.mp3");
  });

  test("damaged, fake and (in this Chromium) undecodable AAC files fail with clear messages", async ({ page }) => {
    await openWithFiles(page, "/en/audio-converter", ["corrupt/audio-truncated.m4a", "corrupt/not-audio.mp3", "audio.m4a", "audio.wav"]);
    // Playwright's Chromium is built without proprietary codecs: no AAC decoder.
    const aac = await page.evaluate(async () => (await AudioDecoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 44100, numberOfChannels: 2 })).supported);
    if (!aac) await expect(page.getByRole("status").filter({ hasText: "can't read AAC" })).toBeVisible();
    await page.getByRole("button", { name: "Convert audio", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(aac ? 2 : 1, { timeout: 60_000 });
    const main = page.locator("main");
    await expect(main).toContainText("format");
    // 22.5: the cut-off M4A is a damaged file, not "no audio track".
    await expect(main).toContainText("damaged or incomplete");
    await expect(main).not.toContainText("no audio track");
    if (!aac) await expect(main).toContainText("can't read the audio in this file");
    const link = page.locator("main li a[download]").last();
    await expect(link).toHaveAttribute("download", "audio.mp3");
  });
});

test.describe("tool: trim-audio", () => {
  test.skip(!hasFfmpeg, "needs ffmpeg/ffprobe to check the output");

  const times = (page: import("@playwright/test").Page) => ({
    start: page.getByRole("textbox", { name: "Start" }),
    end: page.getByRole("textbox", { name: "End" }),
  });

  test("WAV 0:00.5–0:01.5 → a 1-second WAV and MP3 with both tones", async ({ page }) => {
    await openWithFiles(page, "/en/trim-audio", ["audio.wav"]);
    const { start, end } = times(page);
    // The duration is read first: the end field starts at the whole length.
    await expect(end).toHaveValue("0:02.0", { timeout: 20_000 });
    await expect(page.getByRole("radio", { name: "WAV (lossless)" })).toBeChecked();
    await start.fill("0:00.5");
    await end.fill("1.5");
    await expect(page.locator("main")).toContainText("Keeps 0:01.0 of 0:02.0");
    const wav = fileOf(await runTool(page, "Trim audio"));
    expect(wav.name).toBe("audio.wav");
    const p = probe(wav.buf, wav.name);
    expect(p).toMatchObject({ format: "wav", codec: "pcm_s16le", sampleRate: 22050, channels: 2 });
    // Sample-accurate: 22050 frames ± a couple.
    expect(Math.abs(p.duration - 1), `lasts ${p.duration} s`).toBeLessThan(0.005);
    expectTones(p);

    await page.getByRole("button", { name: "Start over" }).click();
    await page.locator('input[type="file"]').first().setInputFiles(join(__dirname, "../fixtures/audio.wav"));
    await expect(end).toHaveValue("0:02.0", { timeout: 20_000 });
    await start.fill("0:01");
    await page.getByText("MP3", { exact: true }).click();
    const mp3 = fileOf(await runTool(page, "Trim audio"));
    expect(mp3.name).toBe("audio.mp3");
    const q = probe(mp3.buf, mp3.name);
    expect(q).toMatchObject({ format: "mp3", codec: "mp3", channels: 2 });
    expect(Math.abs(q.duration - 1), `lasts ${q.duration} s`).toBeLessThan(0.1);
    expectTones(q);
  });

  test("fades in and out start and end in silence; AIFF in, AIFF out", async ({ page }) => {
    await openWithFiles(page, "/en/trim-audio", ["audio.aiff"]);
    await expect(times(page).end).toHaveValue("0:02.0", { timeout: 20_000 });
    await expect(page.getByRole("radio", { name: "AIFF (lossless)" })).toBeChecked();
    await page.getByText("Fade in (2 s)").click();
    await page.getByText("Fade out (2 s)").click();
    const out = fileOf(await runTool(page, "Trim audio"));
    expect(out.name).toBe("audio.aiff");
    const p = probe(out.buf, out.name);
    expect(p).toMatchObject({ format: "aiff", codec: "pcm_s16be", channels: 2 });
    expect(Math.abs(p.duration - 2)).toBeLessThan(0.005);
    // On 2 s each fade is capped at 1 s: ~5 % of the level in the first and last 0.1 s, ~50 % at 0.5 s.
    const full = rms(decode(join(__dirname, "../fixtures/audio.wav")), 0.4, 0.6);
    expect(rms(p.samples, 0, 0.1) / full).toBeLessThan(0.1);
    expect(rms(p.samples, 1.9, 2) / full).toBeLessThan(0.1);
    expect(rms(p.samples, 0.45, 0.55) / full).toBeGreaterThan(0.4);
    expect(rms(p.samples, 0.45, 0.55) / full).toBeLessThan(0.6);
    expect(rms(p.samples, 0.95, 1.05) / full).toBeGreaterThan(0.9);
  });

  test("times outside the audio disable the action; a fake file shows an error", async ({ page }) => {
    await openWithFiles(page, "/en/trim-audio", ["audio.wav"]);
    const { start, end } = times(page);
    await expect(end).toHaveValue("0:02.0", { timeout: 20_000 });
    const action = page.getByRole("button", { name: "Trim audio", exact: true });
    for (const [s, e] of [["0:03", "0:04"], ["1.5", "1"], ["0:00", "1:75"]]) {
      await start.fill(s!);
      await end.fill(e!);
      await expect(action).toBeDisabled();
      await expect(page.locator("main")).toContainText("Invalid times");
    }
    await openWithFiles(page, "/en/trim-audio", ["corrupt/not-audio.mp3"]);
    await expect(toolAlert(page)).toContainText("can't be converted this way", { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Trim audio", exact: true })).toBeDisabled();
  });
});

test.describe("tool: adjust-audio", () => {
  test.skip(!hasFfmpeg, "needs ffmpeg/ffprobe to check the output");

  test("WAV and FLAC → mono MP3 at 48 kHz and 96 kbps", async ({ page }) => {
    await openWithFiles(page, "/en/adjust-audio", ["audio.wav", "audio.flac"]);
    await page.getByText("Mono", { exact: true }).click();
    await page.getByText("48 kHz", { exact: true }).click();
    await page.getByText("96 kbps (voice)", { exact: true }).click();
    await page.getByRole("button", { name: "Adjust audio", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(2, { timeout: 60_000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download all/ }).click()]);
    const entries = unzipEntries(readFileSync((await download.path())!));
    expect(entries.map((e) => e.name).sort()).toEqual(["audio (1).mp3", "audio.mp3"]);
    for (const entry of entries) {
      const p = probe(entry.data, entry.name);
      expect(p, entry.name).toMatchObject({ format: "mp3", codec: "mp3", sampleRate: 48000, channels: 1 });
      expect(Math.abs(p.duration - 2), `${entry.name} lasts ${p.duration} s`).toBeLessThan(0.15);
      expect(Math.abs(p.bitrate - 96_000), `${entry.name} at ${p.bitrate} bps`).toBeLessThan(10_000);
      // Both tones are mixed into the one channel: it isn't silent.
      expect(rms(p.samples, 0.5, 1.5)).toBeGreaterThan(1000);
    }
  });

  test("MP3 → stereo WAV at 44.1 kHz and M4A at 22.05 kHz; Opus explains its fixed rate", async ({ page }) => {
    await openWithFiles(page, "/en/adjust-audio", ["audio.mp3"]);
    await page.getByText("WAV (lossless)", { exact: true }).click();
    await page.getByText("44.1 kHz", { exact: true }).click();
    const wav = fileOf(await runTool(page, "Adjust audio"));
    const p = probe(wav.buf, wav.name);
    expect(p).toMatchObject({ format: "wav", codec: "pcm_s16le", sampleRate: 44100, channels: 2 });
    expectTones(p);

    await page.getByRole("button", { name: "Start over" }).click();
    await page.locator('input[type="file"]').first().setInputFiles(join(__dirname, "../fixtures/audio.mp3"));
    await page.getByText("OGG (Opus)", { exact: true }).click();
    await expect(page.locator("main")).toContainText("always uses 48 kHz");
    await page.getByText("M4A (AAC)", { exact: true }).click();
    await page.getByText("22.05 kHz", { exact: true }).click();
    await page.getByText("Stereo", { exact: true }).click();
    const m4a = fileOf(await runTool(page, "Adjust audio"));
    expect(m4a.name).toBe("audio.m4a");
    const q = probe(m4a.buf, m4a.name);
    expect(q).toMatchObject({ codec: "aac", sampleRate: 22050, channels: 2 });
    expectTones(q);
  });
});

test.describe("tool: normalize-audio", () => {
  test.skip(!hasFfmpeg, "needs ffmpeg/ffprobe to check the output");

  test("peak mode keeps each format and brings the peak to -1 dB", async ({ page }) => {
    await openWithFiles(page, "/en/normalize-audio", ["audio.wav", "audio.aiff"]);
    await page.getByText("Peak level", { exact: true }).click();
    await page.getByRole("button", { name: "Normalize volume", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(2, { timeout: 60_000 });
    // The fixtures peak at -18.1 dB.
    await expect(page.locator("main")).toContainText("Gain applied: +17.");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download all/ }).click()]);
    const entries = unzipEntries(readFileSync((await download.path())!));
    expect(entries.map((e) => e.name).sort()).toEqual(["audio.aiff", "audio.wav"]);
    for (const entry of entries) {
      const v = volume(entry.data, entry.name);
      expect(Math.abs(v.max + 1), `${entry.name} peaks at ${v.max} dB`).toBeLessThanOrEqual(0.2);
      const p = probe(entry.data, entry.name);
      expect(Math.abs(p.duration - 2)).toBeLessThan(0.005);
      expectTones(p);
    }
  });

  test("average loudness → MP3 at about -16 dB; silence fails clearly", async ({ page }) => {
    await openWithFiles(page, "/en/normalize-audio", ["audio.flac", "silence.wav"]);
    await page.getByText("MP3", { exact: true }).click();
    await page.getByRole("button", { name: "Normalize volume", exact: true }).click();
    await expect(page.locator("main li a[download]")).toHaveCount(1, { timeout: 60_000 });
    await expect(page.locator("main")).toContainText("The audio is silent");
    const out = fileOf(await waitForResult(page, page.locator("main a[download]").first(), toolAlert(page).first()));
    expect(out.name).toBe("audio.mp3");
    const v = volume(out.buf, out.name);
    expect(Math.abs(v.mean + 16), `mean ${v.mean} dB`).toBeLessThan(1);
    expect(v.max).toBeLessThanOrEqual(-0.5);
    expectTones(probe(out.buf, out.name));
  });
});

// Convert, trim, adjust and normalize are one tool with optional sections
// (phase 20.4g): each URL opens its section; opening or closing one keeps the files.
test.describe("audio tool: sections", () => {
  const section = (page: import("@playwright/test").Page, name: string) => page.getByRole("button", { name, exact: true });

  test("each page opens its section, in every language", async ({ page }) => {
    test.setTimeout(240_000);
    const pages = { "audio-converter": [], "trim-audio": [0], "adjust-audio": [1], "normalize-audio": [2] } as const;
    for (const locale of locales) {
      for (const [id, expanded] of Object.entries(pages) as [keyof typeof pages, readonly number[]][]) {
        await openWithFiles(page, `/${locale}/${tools[id].slugs[locale]}`, ["audio.mp3"]);
        const toggles = page.locator("main button[aria-expanded]");
        await expect(toggles, `${locale} ${id}`).toHaveCount(3);
        for (const i of [0, 1, 2]) await expect(toggles.nth(i), `${locale} ${id} section ${i}`).toHaveAttribute("aria-expanded", String(expanded.includes(i)));
      }
    }
  });

  test("trim + normalize + MP3 in one pass, with the sections opened on the converter", { tag: "@xb" }, async ({ page }) => {
    test.skip(!hasFfmpeg, "needs ffmpeg/ffprobe to check the output");
    await openWithFiles(page, "/en/audio-converter", ["audio.wav"]);
    expect(await axeViolations(page)).toEqual([]);
    await section(page, "Trim").click();
    await section(page, "Normalize").click();
    await expect(section(page, "Trim")).toHaveAttribute("aria-expanded", "true");
    const end = page.getByRole("textbox", { name: "End" });
    await expect(end).toHaveValue("0:02.0", { timeout: 20_000 });
    await page.getByRole("textbox", { name: "Start" }).fill("0:00.5");
    await end.fill("0:01.5");
    await page.getByText("Peak level", { exact: true }).click();
    await page.getByText("MP3", { exact: true }).click();
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await axeViolations(page)).toEqual([]);
    await page.emulateMedia({ colorScheme: "light" });
    // Two sections open: the button keeps the page's own action.
    const out = fileOf(await runTool(page, "Convert audio"));
    expect(out.name).toBe("audio.mp3");
    await expect(page.locator("main")).toContainText("Trimmed from 0:00.5 to 0:01.5");
    await expect(page.locator("main")).toContainText("Gain applied:");
    const p = probe(out.buf, out.name);
    expect(p).toMatchObject({ format: "mp3", codec: "mp3", channels: 2 });
    expect(Math.abs(p.duration - 1), `lasts ${p.duration} s`).toBeLessThan(0.1);
    // MP3 encoding moves the peak a little around -1 dB.
    expect(Math.abs(volume(out.buf, out.name).max + 1)).toBeLessThan(0.6);
    expectTones(p);
  });

  test("closing trim keeps the files; trim asks for one file when there are several", async ({ page }) => {
    await openWithFiles(page, "/es/recortar-audio", ["audio.wav", "audio.mp3"]);
    await expect(page.locator("main")).toContainText("deja un solo archivo");
    await expect(page.getByRole("button", { name: "Recortar audio", exact: true })).toBeDisabled();
    await section(page, "Recortar").click();
    await expect(section(page, "Recortar")).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: "Convertir audio", exact: true })).toBeEnabled();
    await expect(page.locator("main li").filter({ hasText: /^audio\.(wav|mp3)/ })).toHaveCount(2);
  });
});

test.describe("trim-audio limits text", () => {
  test("the limits box and FAQ say trimming is one file at a time and point to the converter (es, en)", async ({ page }) => {
    await page.goto("/es/recortar-audio");
    const limits = page.locator("main li").filter({ hasText: "para recortar" });
    await expect(limits.first()).toContainText("usa Convertir audio");
    await expect(page.locator("main")).toContainText("Para convertir varios archivos a la vez");
    await page.goto("/en/trim-audio");
    await expect(page.locator("main li").filter({ hasText: "for trimming" }).first()).toContainText("use Audio converter");
    await expect(page.locator("main")).toContainText("To convert several files at once");
  });
});

test.describe("tool: join-audio", () => {
  test.skip(!hasFfmpeg, "needs ffmpeg/ffprobe to check the output");

  test("AIFF, WAV and MP3, reordered, with 1 s of silence between them → one WAV", async ({ page }) => {
    await openWithFiles(page, "/en/join-audio", ["audio.aiff", "audio-24.aif", "audio.mp3"]);
    // Move the MP3 up one place: AIFF, MP3, 24-bit AIFF.
    await page.getByRole("button", { name: "Move audio.mp3 up" }).click();
    await expect(page.locator("main li").filter({ hasText: /\.(aiff?|mp3)/ }).nth(1)).toContainText("audio.mp3");
    await page.getByText("1 s", { exact: true }).click();
    await page.getByText("WAV (lossless)", { exact: true }).click();
    const out = fileOf(await runTool(page, "Join audio"));
    expect(out.name).toBe("audio-joined.wav");
    // MP3 decoders add a few hundredths of padding: 0:07.0 or 0:07.1.
    await expect(page.locator("main")).toContainText(/3 files joined: 0:07\.[01] in total/);
    const p = probe(out.buf, out.name);
    expect(p).toMatchObject({ format: "wav", codec: "pcm_s16le", sampleRate: 22050, channels: 2 });
    // 2 s + 1 s gap + 2 s (MP3) + 1 s gap + 1 s (the 24-bit AIFF).
    expect(Math.abs(p.duration - 7), `lasts ${p.duration} s`).toBeLessThan(0.15);
    const level = rms(p.samples, 0.5, 1.5);
    expect(level).toBeGreaterThan(1000);
    for (const [from, to] of [[2.2, 2.8], [5.2, 5.8]] as const) expect(rms(p.samples, from, to), `silence at ${from} s`).toBeLessThan(level / 50);
    for (const [from, to] of [[0.5, 1.5], [3.5, 4.5], [6.2, 6.8]] as const) {
      expect(rms(p.samples, from, to) / level, `level at ${from} s`).toBeGreaterThan(0.8);
      expect(Math.abs(toneAt(p.samples, 0, from, to) - 440), `left at ${from} s`).toBeLessThan(15);
      expect(Math.abs(toneAt(p.samples, 1, from, to) - 660), `right at ${from} s`).toBeLessThan(15);
    }
  });

  test("Opus at 48 kHz and WAV at 22 kHz → MP3; a fake file is named in the error", async ({ page }) => {
    await openWithFiles(page, "/en/join-audio", ["audio.opus", "audio.wav"]);
    const mp3 = fileOf(await runTool(page, "Join audio"));
    expect(mp3.name).toBe("audio-joined.mp3");
    const p = probe(mp3.buf, mp3.name);
    expect(p).toMatchObject({ format: "mp3", codec: "mp3", sampleRate: 44100, channels: 2 });
    expect(Math.abs(p.duration - 4), `lasts ${p.duration} s`).toBeLessThan(0.15);
    expectTones(p);

    await page.getByRole("button", { name: "Start over" }).click();
    await page.locator('input[type="file"]').first().setInputFiles(["audio.wav", "corrupt/not-audio.mp3"].map((f) => join(__dirname, "../fixtures", f)));
    await page.getByRole("button", { name: "Join audio", exact: true }).click();
    await expect(page.locator("main")).toContainText("not-audio.mp3", { timeout: 30_000 });
    await expect(page.locator("main")).toContainText("can't be converted this way");
    await expect(page.locator("main a[download]")).toHaveCount(0);
  });

  test("a single file can't be joined", async ({ page }) => {
    await openWithFiles(page, "/en/join-audio", ["audio.wav"]);
    await expect(page.getByRole("button", { name: "Join audio", exact: true })).toBeDisabled();
    await expect(page.locator("main")).toContainText("Choose at least 2 files");
  });
});
