"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatFromExtension, type FormatId } from "@/config/formats";
import { tools } from "@/config/tools";
import type { ApiErrorCode } from "@/lib/api-errors";
import { audioSections, planFile, runToolId, sameTarget, type AudioSection as Section, type AudioToolId, type Channels, type OutputTarget, type Rate } from "@/lib/audio/edit-plan";
import type { NormalizeMode } from "@/lib/audio/normalize";
import { audioExtension, audioMime, type AudioBitrate } from "@/lib/audio/options";
import { formatTime, parseTime, validRange } from "@/lib/audio/time";
import { ConversionError, errorCode } from "@/lib/convert-error";
import { runBatch } from "@/lib/jobs";
import { trackTool } from "@/lib/stats-client";
import ToolAlert from "../ToolAlert";
import ToolShell from "../shell/ToolShell";
import { renameExtension, type ShellOutput } from "../shell/state";
import { AudioSection, ChannelsRateFields, NormalizeFields, OutputFields, TrimFields } from "./AudioSections";
import { AUDIO_EXTENSIONS, withTimeLimit } from "./shared";

// Convert, trim, adjust and normalize audio are one tool (phase 20.4g): the
// converter with optional sections, all applied in one convertAudio call.
// /convertir-audio, /recortar-audio, /ajustar-audio and /normalizar-audio open
// it with their section open; opening or closing one keeps the loaded files.

// mediabunny and the WASM encoders load once a file is picked (to read its duration) or when the tool runs.
const engine = () => import("@/lib/audio/convert");

type Support = "checking" | "full" | "noAac" | "none";
type Probe = { status: "loading" } | { status: "ready"; duration: number } | { status: "error"; code: ApiErrorCode };

/** What this browser can decode: WebCodecs at all, and AAC (missing where proprietary codecs aren't built in). */
async function decodeSupport(): Promise<Support> {
  if (typeof AudioDecoder === "undefined") return "none";
  const aac = await AudioDecoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 44100, numberOfChannels: 2 }).catch(() => ({ supported: false }));
  return aac.supported ? "full" : "noAac";
}

const pageSection: Record<AudioToolId, Section | null> = { "audio-converter": null, "trim-audio": "trim", "adjust-audio": "adjust", "normalize-audio": "normalize" };

/** MP3, WAV, FLAC, OGG, M4A/AAC, WebM and AIFF → MP3, WAV, FLAC, OGG (Opus), M4A (AAC) or AIFF, optionally trimmed, remixed and normalized, in the browser. */
export default function AudioTool({ own }: { own: AudioToolId }) {
  const t = useTranslations("AudioTool");
  const ts = useTranslations("Tools");
  const te = useTranslations("ApiErrors");
  const decibels = new Intl.NumberFormat(useLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });

  const [open, setOpen] = useState<Section[]>(() => (pageSection[own] ? [pageSection[own]] : []));
  const [files, setFiles] = useState<File[]>([]);
  // Each page keeps its original defaults: Normalize keeps each format, Adjust uses 128 kbps.
  const [target, setTarget] = useState<OutputTarget>(own === "normalize-audio" ? "same" : "mp3");
  const [bitrate, setBitrate] = useState<AudioBitrate>(own === "adjust-audio" ? 128 : 192);
  const [channels, setChannels] = useState<Channels>("original");
  const [rate, setRate] = useState<Rate>("44100");
  const [mode, setMode] = useState<NormalizeMode>("loudness");
  const [start, setStart] = useState("0:00.0");
  const [end, setEnd] = useState("");
  const [fadeIn, setFadeIn] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);
  const [probe, setProbe] = useState<Probe | null>(null);
  const [playerUrl, setPlayerUrl] = useState<string | null>(null);
  const [support, setSupport] = useState<Support>("checking");
  useEffect(() => {
    void decodeSupport().then(setSupport);
  }, []);

  const trimOpen = open.includes("trim");
  const trimOpenRef = useRef(trimOpen);
  useEffect(() => {
    trimOpenRef.current = trimOpen;
  }, [trimOpen]);
  const single = files.length === 1 ? files[0]! : null;

  // One file: read its duration (this loads the engine) and offer a player to find the times.
  useEffect(() => {
    if (!single) {
      setProbe(null);
      setPlayerUrl(null);
      return;
    }
    let cancelled = false;
    const url = URL.createObjectURL(single);
    setPlayerUrl(url);
    setProbe({ status: "loading" });
    // Trimming keeps the file's format by default (as the trim page always did).
    if (trimOpenRef.current) setTarget((prev) => (prev === "same" ? prev : sameTarget(formatFromExtension(single.name))));
    engine()
      .then((e) => e.probeAudio(single))
      .then(({ duration }) => {
        if (cancelled) return;
        setProbe({ status: "ready", duration });
        setStart(formatTime(0));
        setEnd(formatTime(duration));
      })
      .catch((error) => !cancelled && setProbe({ status: "error", code: errorCode(error) }));
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [single]);

  const duration = probe?.status === "ready" ? probe.duration : null;
  const startS = parseTime(start);
  const endS = parseTime(end);
  const range = startS !== null && endS !== null ? { start: startS, end: endS } : null;
  const rangeOk = duration !== null && range !== null && validRange(range, duration);
  const trimReady = !trimOpen || (single !== null && rangeOk);

  const runId = runToolId(open, own);
  const toggle = (s: Section) => setOpen((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : audioSections.filter((x) => x === s || prev.includes(x))));

  async function process(picked: File[], signal: AbortSignal, onProgress: (p: number) => void): Promise<ShellOutput[]> {
    if (trimOpen && (picked.length !== 1 || !range || !rangeOk)) throw new ConversionError("audioRangeInvalid");
    const settings = { open, target, bitrate, trim: trimOpen && range ? { range, fadeIn, fadeOut } : null, channels, rate, normalize: mode };
    const plans = picked.map((file) => planFile(settings, formatFromExtension(file.name)));
    const limits = tools[runId].limits;
    const results = await runBatch(
      picked,
      (file, job) => {
        const plan = plans[job.index]!;
        return trackTool(
          runId,
          { from: (formatFromExtension(file.name) ?? "mp3") as FormatId, to: plan.target, files: [file] },
          () =>
            withTimeLimit(limits.timeoutMs, job.signal, async (limited) =>
              (await engine()).convertAudio(file, { target: plan.target, bitrate: plan.bitrate }, { signal: limited, onProgress: job.onProgress, edit: plan.edit }),
            ),
          (out) => out.data.length,
        );
      },
      { signal, onProgress },
    );
    return results.map((result, i): ShellOutput => {
      const to = plans[i]!.target;
      const name = renameExtension(picked[i]!.name, audioExtension[to]);
      if (result.status === "error") return { kind: "error", name: picked[i]!.name, code: result.code };
      const notes = [
        trimOpen && range ? t("trimmed", { from: formatTime(range.start), to: formatTime(Math.min(range.end, result.value.duration)) }) : null,
        open.includes("normalize") ? t("gainApplied", { gain: decibels.format(result.value.gainDb ?? 0) }) : null,
      ].filter(Boolean);
      return {
        kind: "file",
        name,
        blob: new Blob([result.value.data as Uint8Array<ArrayBuffer>], { type: audioMime[to] }),
        ...(notes.length ? { message: { ok: true, text: notes.join(" ") } } : {}),
      };
    });
  }

  const trimBody = () => {
    if (!single) return <p className="text-sm text-muted">{t("trimOneFile")}</p>;
    if (probe?.status === "error") return <ToolAlert>{te(probe.code)}</ToolAlert>;
    if (duration === null) return <p className="text-sm text-muted">{t("reading")}</p>;
    return (
      <TrimFields
        duration={duration}
        playerUrl={playerUrl}
        start={start}
        end={end}
        setStart={setStart}
        setEnd={setEnd}
        range={range}
        rangeOk={rangeOk}
        fadeIn={fadeIn}
        fadeOut={fadeOut}
        setFadeIn={setFadeIn}
        setFadeOut={setFadeOut}
      />
    );
  };

  return (
    <ToolShell
      players
      input={{ kind: "files", extensions: AUDIO_EXTENSIONS, multiple: true, maxFileBytes: tools[own].limits.maxFileBytes, ready: trimReady }}
      actionLabel={ts(`${runId}.action`)}
      zipName="fileflect-audio.zip"
      resultKey={open.join(",")}
      onFilesChange={setFiles}
      process={({ files: picked }, { signal, onProgress }) => process(picked, signal, onProgress)}
      options={
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <AudioSection title={t("sections.trim")} open={trimOpen} onToggle={() => toggle("trim")}>
              {trimBody()}
            </AudioSection>
            <AudioSection title={t("sections.adjust")} open={open.includes("adjust")} onToggle={() => toggle("adjust")}>
              <ChannelsRateFields target={target} channels={channels} setChannels={setChannels} rate={rate} setRate={setRate} />
            </AudioSection>
            <AudioSection title={t("sections.normalize")} open={open.includes("normalize")} onToggle={() => toggle("normalize")}>
              <NormalizeFields mode={mode} setMode={setMode} />
            </AudioSection>
          </div>
          <OutputFields target={target} setTarget={setTarget} bitrate={bitrate} setBitrate={setBitrate} />
          {(support === "noAac" || support === "none") && (
            <p role="status" className="text-sm text-muted">
              {t(support === "none" ? "noWebCodecs" : "noAac")}
            </p>
          )}
        </div>
      }
    />
  );
}

export const AudioConverterTool = () => <AudioTool own="audio-converter" />;
export const TrimAudioTool = () => <AudioTool own="trim-audio" />;
export const AdjustAudioTool = () => <AudioTool own="adjust-audio" />;
export const NormalizeAudioTool = () => <AudioTool own="normalize-audio" />;
