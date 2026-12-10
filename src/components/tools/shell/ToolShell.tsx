"use client";

import { Fragment, useEffect, useId, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, CheckCircle2, ChevronDown, ChevronUp, Copy, Download, FileText, RotateCcw, X, XCircle } from "lucide-react";
import AdSlot from "@/components/ads/AdSlot";
import Dropzone from "@/components/converter/Dropzone";
import { useSessionInfo } from "@/components/session/SessionInfo";
import { buttonPrimary, buttonSecondary, card, field } from "@/components/ui/styles";
import type { Engine } from "@/config/formats";
import { limits } from "@/config/limits";
import type { Locale } from "@/i18n/routing";
import type { ApiErrorCode } from "@/lib/api-errors";
import { errorCode } from "@/lib/convert-error";
import { saveBlob } from "@/lib/download";
import { formatBytes } from "@/lib/format";
import { createUrlRegistry } from "@/lib/jobs";
import { zipBlobs } from "@/lib/zip";
import PdfFilePreview from "../PdfFilePreview";
import PdfUnlockForm from "../PdfUnlockForm";
import { openLockedPdf, usePdfLocks } from "../usePdfLocks";
import PrimaryButton from "../PrimaryButton";
import ProgressBar from "../ProgressBar";
import ToolAlert from "../ToolAlert";
import MediaPlayers, { type MediaItem } from "./MediaPlayers";
import BeforeAfter from "./BeforeAfter";
import ResultTable, { EntryList } from "./ResultTable";
import OutputGallery, { type GalleryItem } from "./OutputGallery";
import {
  checkInputs,
  initialShellState,
  outputFiles,
  shellReducer,
  type ErrorPosition,
  type RejectReason,
  type ShellOutput,
} from "./state";

export type ShellInput =
  | {
      kind: "files";
      /** Lower-case extensions without the dot; the processor still checks the content. */
      extensions: readonly string[];
      multiple: boolean;
      /** Lower than the plan's limits when the tool needs it (memory, pages...). */
      maxFiles?: number;
      maxFileBytes?: number;
      /** Also lets the user paste the content instead of picking a file. */
      paste?: { label: string; placeholder?: string };
      /** Accepts 0-byte files (hashes, Base64, archives); other tools reject them as empty. */
      allowEmpty?: boolean;
      /** Shows the files numbered with buttons to reorder them (the order is the one `process` receives). */
      reorderable?: boolean;
      /** False while the tool is still preparing the picked files (e.g. a preview) or its options are invalid. */
      ready?: boolean;
    }
  | { kind: "text"; label: string; placeholder?: string; maxLength?: number }
  /** Generators: only options, nothing to pick or paste; `ready` is false while required options are empty. */
  | { kind: "none"; ready?: boolean };

export interface ShellContext {
  signal: AbortSignal;
  onProgress: (progress: number) => void;
}

interface Props {
  input: ShellInput;
  actionLabel: string;
  /** Tool options shown above the action button. */
  options?: ReactNode;
  process: (input: { files: File[]; text: string }, context: ShellContext) => Promise<ShellOutput[]>;
  /** Name of the ZIP offered when there are several outputs. */
  zipName?: string;
  /** Called with the picked files whenever they change (tools that edit a file before running). */
  onFilesChange?: (files: File[]) => void;
  /** Drawn in each picked file's row instead of the file icon (e.g. a thumbnail of its first page). */
  filePreview?: (file: File) => ReactNode;
  /** Show the text preview of every output (named), not only when there is a single one. */
  textPreviews?: boolean;
  /** Image results are shown as a grid of pictures before the download (one picture per output file). */
  imageGrid?: boolean;
  /** PDF results get a thumbnail of their first page before the download (the first few of them). */
  pdfPreviews?: boolean;
  /** Audio and video results (and the original, with one file) get a player before the download. */
  players?: boolean;
  /** Tools that upload to our server get the plan's server limits. */
  engine?: Engine;
  /** When it changes (e.g. the user picks another pair of formats), a shown result or error goes away; the picked files stay. */
  resultKey?: string;
  /** PDFs with an open password ask for it under their row and are decrypted in the browser before the tool sees them. */
  unlockPdf?: boolean;
}

interface Picked {
  id: number;
  file: File;
}

let nextId = 0;

const AUDIO_EXT = new Set(["mp3", "wav", "flac", "ogg", "oga", "opus", "m4a", "aac", "aiff", "aif", "weba"]);
const VIDEO_EXT = new Set(["mp4", "m4v", "webm", "mov", "mkv", "avi", "ogv"]);

/** Whether a file is audio or video, from its type or, when the browser doesn't give one, its extension. */
function mediaKindOf(type: string, name: string): "audio" | "video" | null {
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("video/")) return "video";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_EXT.has(ext) ? "audio" : VIDEO_EXT.has(ext) ? "video" : null;
}

function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Pasted text up to this length; bigger content goes through a file. */
const MAX_PASTE_CHARS = 5_000_000;
/** The in-page preview of a text output stops here (the download has everything). */
const PREVIEW_CHARS = 100_000;
/** With several text outputs, only this many are previewed (the downloads have all). */
const MAX_TEXT_PREVIEWS = 5;
/** With several audio or video results, only this many get a player (the downloads have all). */
const MAX_PLAYERS = 4;

/**
 * Generic tool UI: file or text input, options, run with progress and
 * cancel, then the outputs with individual downloads or one ZIP. Limits shown
 * to the user are the ones enforced (plan limits, or the tool's own).
 */
export default function ToolShell({ input, actionLabel, options, process, zipName = "fileflect.zip", onFilesChange, filePreview, textPreviews = false, imageGrid = false, players = false, pdfPreviews = false, engine = "browser", resultKey, unlockPdf = false }: Props) {
  const t = useTranslations("ToolUi");
  const tc = useTranslations("Common");
  const tconv = useTranslations("Converter");
  const te = useTranslations("ApiErrors");
  const locale = useLocale() as Locale;
  const { plan } = useSessionInfo();
  const [state, dispatch] = useReducer(shellReducer, initialShellState);
  const [files, setFiles] = useState<Picked[]>([]);
  const [rejected, setRejected] = useState<{ name: string; reason: RejectReason }[]>([]);
  const [text, setText] = useState("");
  // The files of the last run, to offer the original next to the result in a player.
  const [ranFiles, setRanFiles] = useState<File[]>([]);
  const controller = useRef<AbortController | null>(null);
  const [urls] = useState(() => createUrlRegistry());

  const errorText = (code: ApiErrorCode, position?: ErrorPosition) =>
    position ? `${te(code)} ${t("errorAt", { line: position.line, column: position.column })}` : te(code);

  const planLimits = limits[plan];
  const planBatch = engine === "server" ? planLimits.serverMaxBatch : planLimits.browserMaxBatch;
  const planFileBytes = engine === "server" ? planLimits.serverMaxFileBytes : planLimits.browserMaxFileBytes;
  const maxFiles = input.kind === "files" ? (input.multiple ? Math.min(input.maxFiles ?? Infinity, planBatch) : 1) : 0;
  const reorderable = input.kind === "files" && !!input.reorderable && input.multiple;
  const maxFileBytes = input.kind === "files" ? Math.min(input.maxFileBytes ?? Infinity, planFileBytes) : 0;

  const filesListener = useRef(onFilesChange);
  useEffect(() => {
    filesListener.current = onFilesChange;
  });
  const locks = usePdfLocks(files, unlockPdf);
  const blocked = files.some((f) => locks.get(f.id) !== "ok");
  // Tools that edit the picked files (previews, readers) only see the ones they can open.
  useEffect(() => filesListener.current?.(files.filter((f) => locks.get(f.id) === "ok").map((f) => f.file)), [files, locks]);

  // Other settings than the ones the result was made with: back to the form, keeping the files.
  const shownKey = useRef(resultKey);
  useEffect(() => {
    if (shownKey.current === resultKey) return;
    shownKey.current = resultKey;
    controller.current?.abort();
    controller.current = null;
    urls.revokeAll();
    dispatch({ type: "reset" });
  }, [resultKey, urls]);

  // Leaving the page stops the work and frees the result URLs.
  useEffect(() => () => {
    controller.current?.abort();
    urls.revokeAll();
  }, [urls]);

  // One object URL per output, created once when the run ends.
  const links = useMemo(
    () => (state.status === "done" ? state.outputs.map((o) => (o.kind === "file" ? urls.create(o.blob) : "")) : []),
    [state, urls],
  );
  // Pictures of what the results contain (a deck's slides, the images found in a PDF) and how many there are in all.
  const playerTotal = state.status === "done" ? state.outputs.filter((o) => o.kind === "file" && (o.blob.type.startsWith("audio/") || o.blob.type.startsWith("video/"))).length : 0;
  const gallery = useMemo(() => {
    if (state.status !== "done") return { items: [] as GalleryItem[], total: 0 };
    const items = state.outputs.flatMap((output): GalleryItem[] =>
            output.kind !== "file" ? [] : (output.gallery ?? (imageGrid && output.blob.type.startsWith("image/") ? [{ blob: output.blob, alt: output.name }] : [])),
          );
    const total = state.outputs.reduce((sum, o) => sum + (o.kind === "file" ? (o.galleryTotal ?? o.gallery?.length ?? 0) : 0), 0);
    return { items, total: Math.max(total, items.length) };
  }, [state, imageGrid]);
  // The "before" picture of a single image result that offers a comparison.
  const beforeLink = useMemo(() => {
    const only = state.status === "done" && state.outputs.length === 1 ? state.outputs[0]! : null;
    return only?.kind === "file" && only.compare ? urls.create(only.compare.before) : null;
  }, [state, urls]);

  // Players for audio and video results (and for the original when a single file went in), created with the result.
  const mediaItems = useMemo((): MediaItem[] => {
    if (!players || state.status !== "done") return [];
    const results = state.outputs.flatMap((o) => {
      if (o.kind !== "file") return [];
      // A result is a player only when its own type says so (a GIF or a text file is not).
      const kind: "audio" | "video" | null = o.blob.type.startsWith("audio/") ? "audio" : o.blob.type.startsWith("video/") ? "video" : null;
      return kind ? [{ o, kind }] : [];
    });
    const original = ranFiles.length === 1 ? ranFiles[0]! : null;
    const originalKind = original ? mediaKindOf(original.type, original.name) : null;
    // The original is shown whenever the result is a player or a GIF made from it (Video to GIF).
    const gifFromVideo = state.outputs.length === 1 && state.outputs[0]!.kind === "file" && state.outputs[0]!.blob.type === "image/gif";
    const items: MediaItem[] = [];
    if (original && originalKind && (results.length > 0 || gifFromVideo) && state.outputs.length === 1) {
      items.push({ url: urls.create(original), kind: originalKind, label: t("mediaOriginal") });
    }
    for (const { o, kind } of results.slice(0, MAX_PLAYERS)) {
      if (o.kind === "file") items.push({ url: urls.create(o.blob), kind, label: state.outputs.length === 1 ? t("mediaResult") : o.name });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ranFiles` only changes with a new run, which also changes `state`
  }, [state, urls, t, players]);

  function pick(picked: File[]) {
    if (input.kind !== "files") return;
    const already = input.multiple ? files.length : 0;
    const check = checkInputs(picked, { extensions: input.extensions, maxFiles, maxFileBytes, allowEmpty: input.allowEmpty }, already);
    const added = check.accepted.map((file) => ({ id: nextId++, file }));
    setFiles((prev) => (input.multiple ? [...prev, ...added] : added.length ? added : prev));
    setRejected(check.rejected.map((r) => ({ name: r.file.name, reason: r.reason })));
  }

  async function run() {
    const abort = new AbortController();
    controller.current = abort;
    dispatch({ type: "start" });
    setRanFiles(files.map((f) => f.file));
    try {
      const outputs = await process(
        // A picked file wins over pasted text (the paste box hides once a file is chosen).
        { files: files.map((f) => f.file), text: files.length > 0 ? "" : text },
        { signal: abort.signal, onProgress: (progress) => dispatch({ type: "progress", progress }) },
      );
      if (abort.signal.aborted) return;
      dispatch({ type: "finish", outputs });
    } catch (error) {
      if (abort.signal.aborted) return;
      console.error(error);
      dispatch({ type: "fail", code: errorCode(error) });
    } finally {
      if (controller.current === abort) controller.current = null;
    }
  }

  function cancel() {
    controller.current?.abort();
    controller.current = null;
    dispatch({ type: "fail", code: "jobCancelled" });
  }

  function reset() {
    urls.revokeAll();
    setFiles([]);
    setRejected([]);
    setText("");
    dispatch({ type: "reset" });
  }

  if (state.status === "done") {
    const downloads = outputFiles(state);
    return (
      <>
        <div className={`${card} flex animate-rise flex-col gap-4 p-4 sm:p-6`}>
          <p role="status" className="flex items-center gap-2 font-display text-xl font-bold">
            <CheckCircle2 aria-hidden="true" className="h-6 w-6 text-success" />
            {t("result")}
          </p>
          <ul className="flex flex-col gap-2">
            {state.outputs.map((output, i) => (
              <li
                key={i}
                className={`flex items-center gap-2 rounded-xl border p-2.5 text-sm ${
                  output.kind === "error" ? "flex-wrap border-danger/30 bg-danger-soft/60" : "border-border"
                }`}
              >
                <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate font-medium" title={output.name}>
                  {output.name}
                </span>
                {output.kind === "file" ? (
                  <>
                    <span className="shrink-0 text-muted tabular-nums">{formatBytes(output.blob.size, locale)}</span>
                    <a
                      href={links[i]}
                      download={output.name}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-brand hover:bg-brand-soft"
                    >
                      <Download aria-hidden="true" className="h-4 w-4" />
                      {tc("download")}
                      <span className="sr-only">{output.name}</span>
                    </a>
                  </>
                ) : (
                  // Below the name: error messages can be long and must wrap on phones.
                  <span className="min-w-0 basis-full pl-6 text-danger">{errorText(output.code, output.position)}</span>
                )}
              </li>
            ))}
          </ul>
          {state.outputs.map((output, i) =>
            output.kind === "file" && output.message ? (
              <p
                key={i}
                className={`flex items-start gap-2 rounded-xl p-3 text-sm font-semibold ${
                  output.message.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
                }`}
              >
                {output.message.ok ? (
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                {output.message.text}
              </p>
            ) : null,
          )}
          {beforeLink && state.outputs[0]!.kind === "file" && (
            <BeforeAfter before={beforeLink} after={links[0]!} alt={state.outputs[0]!.name} pixelated={state.outputs[0]!.compare?.pixelated} />
          )}
          <MediaPlayers items={mediaItems} />
          {players && playerTotal > MAX_PLAYERS && <p className="text-sm text-muted">{t("galleryMore", { shown: MAX_PLAYERS, total: playerTotal })}</p>}
          {gallery.items.length > 0 && <OutputGallery items={gallery.items} total={gallery.total} />}
          {!imageGrid && !beforeLink && state.outputs.length === 1 && state.outputs[0]!.kind === "file" && state.outputs[0]!.blob.type.startsWith("image/") && (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not an optimizable asset
            <img
              src={links[0]}
              alt={state.outputs[0]!.name}
              className="mx-auto max-h-72 w-auto max-w-full rounded-lg border border-border bg-white object-contain"
            />
          )}
          {state.outputs.length === 1 && state.outputs[0]!.kind === "file" && state.outputs[0]!.preview !== undefined && (
            <TextPreview text={state.outputs[0]!.preview} />
          )}
          {pdfPreviews && state.outputs.some((o) => o.kind === "file" && o.blob.type === "application/pdf") && (
            <ul className="flex flex-wrap gap-4">
              {state.outputs
                .flatMap((o) => (o.kind === "file" && o.blob.type === "application/pdf" ? [o] : []))
                .slice(0, MAX_PLAYERS)
                .map((o, i) => (
                  <li key={`${i}-${o.name}`} className="flex min-w-0 max-w-full items-center gap-3">
                    <PdfFilePreview file={o.blob} name={o.name} size="lg" />
                    <span className="min-w-0 break-all text-sm text-muted">{o.name}</span>
                  </li>
                ))}
            </ul>
          )}
          {state.outputs.length === 1 && state.outputs[0]!.kind === "file" && state.outputs[0]!.table && <ResultTable table={state.outputs[0]!.table} />}
          {state.outputs.length === 1 && state.outputs[0]!.kind === "file" && state.outputs[0]!.entries && <EntryList entries={state.outputs[0]!.entries} />}
          {textPreviews &&
            state.outputs.length > 1 &&
            state.outputs.flatMap((o) => (o.kind === "file" && o.table ? [o] : [])).slice(0, MAX_TEXT_PREVIEWS).map((o, i) => (
              <ResultTable key={`t${i}-${o.name}`} table={o.table!} name={o.name} />
            ))}
          {textPreviews &&
            state.outputs.length > 1 &&
            state.outputs.flatMap((o) => (o.kind === "file" && o.preview !== undefined ? [o] : [])).slice(0, MAX_TEXT_PREVIEWS).map((o, i) => (
              <TextPreview key={`${i}-${o.name}`} text={o.preview!} name={o.name} />
            ))}
          <div className="flex flex-col gap-3 sm:flex-row">
            {downloads.length > 1 && (
              <button
                type="button"
                className={`${buttonPrimary} w-full sm:w-auto`}
                onClick={async () => saveBlob(await zipBlobs(downloads), zipName)}
              >
                <Download aria-hidden="true" className="h-5 w-5" />
                {tconv("downloadAll", { count: downloads.length })}
              </button>
            )}
            <button type="button" onClick={reset} className={`${buttonSecondary} w-full sm:w-auto`}>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              {t("startOver")}
            </button>
          </div>
        </div>
        <AdSlot placement="result" className="mt-8" />
      </>
    );
  }

  const processing = state.status === "processing";
  const hasText = text.trim().length > 0;
  const hasInput =
    input.kind === "files"
      ? input.ready !== false && !blocked && (files.length > 0 || (!!input.paste && hasText))
      : input.kind === "text" ? hasText : input.ready !== false;

  return (
    <div className="flex flex-col gap-4">
      {input.kind === "files" ? (
        <>
          <Dropzone
            onFiles={pick}
            compact={files.length > 0}
            accept={input.extensions.map((e) => `.${e}`).join(",") || undefined}
            multiple={input.multiple}
          />
          <p className="text-sm text-muted">
            {input.multiple
              ? t("limitsMultiple", { count: maxFiles, size: formatBytes(maxFileBytes, locale) })
              : t("limitsSingle", { size: formatBytes(maxFileBytes, locale) })}
          </p>
        </>
      ) : input.kind === "text" ? (
        <TextInput label={input.label} placeholder={input.placeholder} maxLength={input.maxLength} value={text} onChange={setText} />
      ) : null}
      {input.kind === "files" && input.paste && files.length === 0 && (
        <TextInput
          label={input.paste.label}
          placeholder={input.paste.placeholder}
          maxLength={MAX_PASTE_CHARS}
          value={text}
          onChange={setText}
        />
      )}
      {rejected.length > 0 && (
        <ToolAlert>
          {rejected.map((r) => `${r.name}: ${te(r.reason)}`).join(" · ")}
        </ToolAlert>
      )}
      {(hasInput || files.length > 0 || hasText || input.kind === "none" || state.status === "error") && (
        <div className={`${card} flex flex-col gap-4 p-4 sm:p-6`}>
          {files.length > 0 && (
            <ul className="flex flex-col gap-2">
              {files.map((f, i) => (
                <Fragment key={f.id}>
                <li className="flex items-center gap-2 rounded-xl border border-border p-2.5 text-sm">
                  {reorderable ? (
                    <span className="w-5 shrink-0 text-right text-muted tabular-nums">{i + 1}</span>
                  ) : filePreview ? (
                    filePreview(f.file)
                  ) : (
                    <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-muted" />
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{f.file.name}</span>
                  <span className="shrink-0 text-muted tabular-nums">{formatBytes(f.file.size, locale)}</span>
                  {reorderable &&
                    ([
                      [-1, ChevronUp, "moveUp"],
                      [1, ChevronDown, "moveDown"],
                    ] as const).map(([delta, Icon, label]) => (
                      <button
                        key={label}
                        type="button"
                        disabled={processing || i + delta < 0 || i + delta >= files.length}
                        onClick={() => setFiles((prev) => moveItem(prev, i, i + delta))}
                        aria-label={t(label, { name: f.file.name })}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
                      >
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </button>
                    ))}
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setFiles((prev) => prev.filter((p) => p.id !== f.id))}
                    aria-label={tconv("remove", { name: f.file.name })}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </li>
                {locks.get(f.id) === "locked" && (
                  <li>
                    <PdfUnlockForm
                      name={files.length > 1 ? f.file.name : undefined}
                      onUnlock={async (password) => {
                        const opened = await openLockedPdf(f.file, password);
                        setFiles((prev) => prev.map((p) => (p.id === f.id ? { ...p, file: opened } : p)));
                      }}
                    />
                  </li>
                )}
                </Fragment>
              ))}
            </ul>
          )}
          {options}
          {processing && <ProgressBar value={state.progress} label={t("working")} />}
          {state.status === "error" && <ToolAlert>{errorText(state.code, state.position)}</ToolAlert>}
          <div className="flex flex-wrap gap-3">
            <PrimaryButton onClick={run} disabled={processing || !hasInput}>
              {processing ? t("working") : actionLabel}
            </PrimaryButton>
            {processing && (
              <button type="button" onClick={cancel} className={buttonSecondary}>
                {t("cancel")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TextInput({
  label,
  placeholder,
  maxLength,
  value,
  onChange,
}: {
  label: string;
  placeholder?: string;
  maxLength?: number;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-2 text-sm font-semibold">
      {label}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={8}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={`${field} py-2 font-mono text-sm font-normal`}
      />
    </label>
  );
}

/** Read-only view of a text result with a copy button. */
function TextPreview({ text, name }: { text: string; name?: string }) {
  const t = useTranslations("ToolUi");
  const labelId = useId();
  const [copied, setCopied] = useState(false);
  const shown = text.length > PREVIEW_CHARS ? text.slice(0, PREVIEW_CHARS) : text;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (permissions, insecure context): the download still works.
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-semibold">
          {t("preview")}
          {name ? ` · ${name}` : ""}
        </span>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft">
          {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
          <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
        </button>
      </div>
      <textarea
        readOnly
        aria-labelledby={labelId}
        value={shown}
        rows={10}
        spellCheck={false}
        className={`${field} py-2 font-mono text-sm`}
      />
      {shown.length < text.length && <p className="text-sm text-muted">{t("previewTruncated")}</p>}
    </div>
  );
}
