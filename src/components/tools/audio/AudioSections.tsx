"use client";

// Pieces of the audio tool (phase 20.4g): a collapsible section, the trim
// fields (player, times with "use current position", fades), channels and
// sample rate, normalize modes and the output format with its quality.
import { useId, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonSecondary, field } from "@/components/ui/styles";
import { FADE_SECONDS, isLossy, rateChoices, shownRate, type Channels, type OutputTarget, type Rate } from "@/lib/audio/edit-plan";
import { normalizeModes, type NormalizeMode } from "@/lib/audio/normalize";
import { audioBitrates, audioTargets, type AudioBitrate } from "@/lib/audio/options";
import { formatTime, type TrimRange } from "@/lib/audio/time";
import Checkbox from "../Checkbox";
import ChoiceGroup from "../ChoiceGroup";

/** A section that applies while it is open; closing it keeps its values and the loaded files. */
export function AudioSection({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="rounded-xl border border-border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium hover:text-brand"
      >
        <span>{title}</span>
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={id} className="flex flex-col gap-4 border-t border-border p-3">
          {children}
        </div>
      )}
    </div>
  );
}

interface TrimProps {
  duration: number;
  playerUrl: string | null;
  start: string;
  end: string;
  setStart: (v: string) => void;
  setEnd: (v: string) => void;
  range: TrimRange | null;
  rangeOk: boolean;
  fadeIn: boolean;
  fadeOut: boolean;
  setFadeIn: (v: boolean) => void;
  setFadeOut: (v: boolean) => void;
}

/** Player, start and end (typed or taken from the player) and the fades. */
export function TrimFields({ duration, playerUrl, start, end, setStart, setEnd, range, rangeOk, fadeIn, fadeOut, setFadeIn, setFadeOut }: TrimProps) {
  const t = useTranslations("AudioTool");
  const id = useId();
  const player = useRef<HTMLAudioElement>(null);

  const setFromPlayer = (set: (v: string) => void) => {
    const now = player.current?.currentTime;
    if (now !== undefined && Number.isFinite(now)) set(formatTime(now));
  };

  const timeField = (key: "start" | "end", value: string, set: (v: string) => void) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${key}`} className="text-sm font-medium">
        {t(key)}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={`${id}-${key}`}
          value={value}
          onChange={(e) => set(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!rangeOk}
          aria-describedby={`${id}-hint`}
          className={`h-10 w-32 tabular-nums ${field}`}
        />
        {playerUrl && (
          <button
            type="button"
            className={`${buttonSecondary} h-10 px-3 text-sm`}
            aria-label={`${t(key)}: ${t(key === "start" ? "startHere" : "endHere")}`}
            onClick={() => setFromPlayer(set)}
          >
            {t(key === "start" ? "startHere" : "endHere")}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* The browser may not play every format (FLAC or AIFF in some); the times can still be typed. */}
      {playerUrl && <audio ref={player} src={playerUrl} controls preload="metadata" className="w-full" aria-label={t("player")} />}
      <div className="flex flex-wrap gap-4">
        {timeField("start", start, setStart)}
        {timeField("end", end, setEnd)}
      </div>
      <p id={`${id}-hint`} className={`text-xs ${rangeOk ? "text-muted" : "text-danger"}`}>
        {rangeOk && range
          ? t("selection", { length: formatTime(Math.min(range.end, duration) - range.start), total: formatTime(duration) })
          : t("rangeInvalid", { total: formatTime(duration) })}
      </p>
      <div className="flex flex-col gap-2">
        <Checkbox checked={fadeIn} onChange={setFadeIn} label={t("fadeIn", { seconds: FADE_SECONDS })} />
        <Checkbox checked={fadeOut} onChange={setFadeOut} label={t("fadeOut", { seconds: FADE_SECONDS })} />
      </div>
    </>
  );
}

/** Channels and sample rate (Opus always runs at 48 kHz). */
export function ChannelsRateFields({ target, channels, setChannels, rate, setRate }: { target: OutputTarget; channels: Channels; setChannels: (c: Channels) => void; rate: Rate; setRate: (r: Rate) => void }) {
  const t = useTranslations("AudioTool");
  return (
    <>
      <ChoiceGroup
        legend={t("channels")}
        value={channels}
        onChange={setChannels}
        options={(["original", "1", "2"] as const).map((c) => ({ value: c, label: t(`channelOptions.${c}`) }))}
      />
      {target === "ogg" ? (
        <p className="text-sm text-muted">{t("opusRate")}</p>
      ) : (
        <ChoiceGroup
          legend={t("sampleRate")}
          value={shownRate(target, rate)}
          onChange={setRate}
          options={rateChoices(target).map((r) => ({ value: r, label: r === "original" ? t("rateOriginal") : t("rateKhz", { khz: Number(r) / 1000 }) }))}
        />
      )}
    </>
  );
}

/** Peak or average loudness, with what each does. */
export function NormalizeFields({ mode, setMode }: { mode: NormalizeMode; setMode: (m: NormalizeMode) => void }) {
  const t = useTranslations("AudioTool");
  return (
    <>
      <ChoiceGroup legend={t("normalizeMode")} value={mode} onChange={setMode} options={normalizeModes.map((m) => ({ value: m, label: t(`normalizeModes.${m}`) }))} />
      <p className="text-sm text-muted">{t(`normalizeHints.${mode}`)}</p>
    </>
  );
}

/** Output format ("same" keeps each file's when it can be written) and quality for the lossy ones (Opus up to 256 kbps). */
export function OutputFields({ target, setTarget, bitrate, setBitrate }: { target: OutputTarget; setTarget: (t: OutputTarget) => void; bitrate: AudioBitrate; setBitrate: (b: AudioBitrate) => void }) {
  const t = useTranslations("AudioTool");
  const lossy = isLossy(target);
  return (
    <>
      <ChoiceGroup
        legend={t("target")}
        value={target}
        onChange={setTarget}
        options={[{ value: "same" as OutputTarget, label: t("targetSame") }, ...audioTargets.map((f) => ({ value: f as OutputTarget, label: t(`targets.${f}`) }))]}
      />
      {lossy && (
        <ChoiceGroup
          legend={t("bitrate")}
          value={String(bitrate)}
          onChange={(value) => setBitrate(Number(value) as AudioBitrate)}
          options={audioBitrates.filter((b) => target !== "ogg" || b <= 256).map((b) => ({ value: String(b), label: t(`bitrates.${b}`) }))}
        />
      )}
      {target !== "same" && <p className="text-sm text-muted">{t(lossy ? "lossyNote" : "losslessNote")}</p>}
    </>
  );
}
