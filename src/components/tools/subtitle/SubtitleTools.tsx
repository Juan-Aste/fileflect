"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { field } from "@/components/ui/styles";
import { formats } from "@/config/formats";
import { tools, type ToolId } from "@/config/tools";
import { convertSubtitleInput, syncSubtitleInput } from "@/lib/data/client";
import { runBatch, type JobOptions } from "@/lib/jobs";
import { trackTool } from "@/lib/stats-client";
import { detectSubtitleFormat, subtitleFormats, type SubtitleFormat, type SubtitleResult, type SyncOptions } from "@/lib/subtitle/subtitle";
import Checkbox from "../Checkbox";
import ChoiceGroup from "../ChoiceGroup";
import ToolShell, { type ShellContext } from "../shell/ToolShell";
import { renameExtension, type ShellOutput } from "../shell/state";

const extensions = [...subtitleFormats, "txt"];
const placeholder = "1\n00:00:01,000 --> 00:00:03,500\nHola, ¿cómo estás?";
const frameRates = ["23.976", "24", "25", "29.97", "30"] as const;
type FrameRate = (typeof frameRates)[number];

/** Format of a picked file by its extension, or of pasted text by its content. */
function inputFormat(file: File | null, text: string): SubtitleFormat {
  const ext = file?.name.split(".").pop()?.toLowerCase();
  if (ext && (subtitleFormats as readonly string[]).includes(ext)) return ext as SubtitleFormat;
  return (file ? null : detectSubtitleFormat(text)) ?? "srt";
}

type Run = (source: File | string, job: JobOptions, from: SubtitleFormat) => Promise<SubtitleResult & { format?: SubtitleFormat }>;

// Convert and sync subtitles are one tool (phase 20.4j): the same options, two
// modes. /convertir-subtitulos and /sincronizar-subtitulos open their own
// mode; switching keeps the loaded files or the pasted text. Converting takes
// optional timing changes; syncing takes an optional output format (by
// default it keeps each file's own, and then only the times change).
type SubtitleToolId = "subtitle-converter" | "subtitle-sync";
type Target = SubtitleFormat | "same";
const modes: readonly SubtitleToolId[] = ["subtitle-converter", "subtitle-sync"];

function useSubtitleRun(id: ToolId) {
  const t = useTranslations("SubtitleTools");
  return async (
    { files, text }: { files: File[]; text: string },
    { signal, onProgress }: ShellContext,
    to: (from: SubtitleFormat) => SubtitleFormat,
    run: Run,
  ): Promise<ShellOutput[]> => {
    const inputs: (File | null)[] = files.length > 0 ? files : [null];
    const results = await runBatch(
      inputs,
      (file, job) => {
        const from = inputFormat(file, text);
        return trackTool(
          id,
          { from, to: to(from), files: [file ?? new Blob([text], { type: "text/plain" })] },
          () => run(file ?? text, job, from),
          (out) => out.text.length,
        );
      },
      { signal, onProgress },
    );
    return results.map((result, i): ShellOutput => {
      const from = inputFormat(inputs[i] ?? null, text);
      const name = inputs[i]?.name ?? `subtitles.${from}`;
      if (result.status === "error") return { kind: "error", name, code: result.code };
      const { text: out, cues, lostStyling, dropped } = result.value;
      const format = result.value.format ?? to(from);
      const notes = [t("cues", { count: cues }), ...(dropped > 0 ? [t("dropped", { count: dropped })] : []), ...(lostStyling ? [t("lostStyling")] : [])];
      return {
        kind: "file",
        name: renameExtension(name, format),
        blob: new Blob([out], { type: `${formats[format].mime};charset=utf-8` }),
        preview: out,
        message: { ok: true, text: notes.join(" ") },
      };
    });
  };
}

/** Seconds as typed ("-2,5" or "1.25") → ms; null when it isn't a number or is absurd. */
export function parseOffset(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const ms = Math.round(Number(normalized) * 1000);
  return Math.abs(ms) <= 24 * 3_600_000 ? ms : null;
}

function SubtitleTool({ initial }: { initial: SubtitleToolId }) {
  const t = useTranslations("SubtitleTools");
  const toolTexts = useTranslations("Tools");
  const offsetId = useId();
  const fromId = useId();
  const toId = useId();
  const [mode, setMode] = useState<SubtitleToolId>(initial);
  const [convertTarget, setConvertTarget] = useState<SubtitleFormat>("vtt");
  const [syncTarget, setSyncTarget] = useState<Target>("same");
  const [offset, setOffset] = useState("0");
  const [changeFps, setChangeFps] = useState(false);
  const [fromFps, setFromFps] = useState<FrameRate>("23.976");
  const [toFps, setToFps] = useState<FrameRate>("25");
  const [timingOpen, setTimingOpen] = useState(false);
  const run = useSubtitleRun(mode);

  const converting = mode === "subtitle-converter";
  const target: Target = converting ? convertTarget : syncTarget;
  const offsetMs = parseOffset(offset);
  const fpsChange = changeFps && fromFps !== toFps;
  const timingChange = offsetMs !== 0 || fpsChange;
  const sync: SyncOptions = { offsetMs: offsetMs ?? 0, ...(changeFps ? { fps: { from: Number(fromFps), to: Number(toFps) } } : {}) };
  // Nothing to do with an invalid offset; syncing also needs a change (times or format).
  const ready = offsetMs !== null && (converting || timingChange || target !== "same");

  const select = (id: string, label: string, value: FrameRate, onChange: (v: FrameRate) => void) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as FrameRate)} className={`h-10 ${field}`}>
        {frameRates.map((rate) => (
          <option key={rate} value={rate}>
            {t("fpsValue", { fps: rate })}
          </option>
        ))}
      </select>
    </div>
  );

  const timing = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={offsetId} className="text-sm font-medium">
          {t("offset")}
        </label>
        <input
          id={offsetId}
          value={offset}
          onChange={(e) => setOffset(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={offsetMs === null}
          aria-describedby={`${offsetId}-hint`}
          className={`h-10 w-40 ${field}`}
        />
        <span id={`${offsetId}-hint`} className={`text-xs ${offsetMs === null ? "text-danger" : "text-muted"}`}>
          {offsetMs === null ? t("offsetInvalid") : t("offsetHint")}
        </span>
      </div>
      <Checkbox checked={changeFps} onChange={setChangeFps} label={t("changeFps")} />
      {changeFps && (
        <div className="flex flex-wrap gap-4">
          {select(fromId, t("fpsFrom"), fromFps, setFromFps)}
          {select(toId, t("fpsTo"), toFps, setToFps)}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <ChoiceGroup legend={t("mode")} value={mode}
        onChange={(m) => {
          // Timing values carry over between modes: never leave them applied out of sight.
          if (m === "subtitle-converter" && (timingChange || offsetMs === null)) setTimingOpen(true);
          setMode(m);
        }} options={modes.map((m) => ({ value: m, label: toolTexts(`${m}.action`) }))} />
      <ToolShell
        textPreviews
        resultKey={mode}
        input={{
          kind: "files",
          extensions,
          multiple: true,
          maxFileBytes: tools[mode].limits.maxFileBytes,
          paste: { label: t("paste"), placeholder },
          ready,
        }}
        actionLabel={toolTexts(`${mode}.action`)}
        zipName={converting ? `fileflect-${convertTarget}.zip` : "fileflect-subtitles.zip"}
        options={
          <div className="flex flex-col gap-4">
            <ChoiceGroup
              legend={converting ? t("target") : t("output")}
              value={target}
              onChange={(v) => (converting ? setConvertTarget(v as SubtitleFormat) : setSyncTarget(v))}
              options={[
                ...(converting ? [] : [{ value: "same" as Target, label: t("sameFormat") }]),
                ...subtitleFormats.map((f) => ({ value: f as Target, label: t(`format.${f}`) })),
              ]}
            />
            {converting ? (
              <div className="rounded-xl border border-border">
                <button
                  type="button"
                  aria-expanded={timingOpen}
                  aria-controls={timingOpen ? `${offsetId}-timing` : undefined}
                  onClick={() => setTimingOpen((o) => !o)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium hover:text-brand"
                >
                  <span>{t("timing")}</span>
                  <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${timingOpen ? "rotate-180" : ""}`} />
                </button>
                {timingOpen && (
                  <div id={`${offsetId}-timing`} className="border-t border-border p-3">
                    {timing}
                  </div>
                )}
              </div>
            ) : (
              timing
            )}
          </div>
        }
        process={(input, context) =>
          run(
            input,
            context,
            (from) => (target === "same" ? from : target),
            (source, job, from) => {
              const to = target === "same" ? from : target;
              // Converting, or syncing into another format: parse and rewrite. Syncing in the file's own format edits only its times.
              if (converting || to !== from) return convertSubtitleInput(source, to, job, timingChange ? sync : undefined);
              return syncSubtitleInput(source, sync, job);
            },
          )
        }
      />
    </div>
  );
}

export const SubtitleConverterTool = () => <SubtitleTool initial="subtitle-converter" />;
export const SubtitleSyncTool = () => <SubtitleTool initial="subtitle-sync" />;
