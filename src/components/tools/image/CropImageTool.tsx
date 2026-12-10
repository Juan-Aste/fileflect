"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { formats, formatFromExtension, type FormatId } from "@/config/formats";
import { tools } from "@/config/tools";
import type { ApiErrorCode } from "@/lib/api-errors";
import { ConversionError, errorCode } from "@/lib/convert-error";
import { aspectPresets, aspectRatio, fitAspect, type AspectId, type Rect, type Size } from "@/lib/image/crop-rect";
import { addStep, orientRect, orientedSize, stepOrientation, UPRIGHT, type Orientation, type OrientStep } from "@/lib/image/orient";
import { cropImageFile, previewImageFile } from "@/lib/image/tools-client";
import { trackTool } from "@/lib/stats-client";
import ChoiceGroup from "../ChoiceGroup";
import ToolAlert from "../ToolAlert";
import ToolShell from "../shell/ToolShell";
import { renameExtension, type ShellOutput } from "../shell/state";
import CropEditor from "./CropEditor";

const info = tools["crop-image"];
const extensions = info.inputs.flatMap((f) => formats[f].extensions);

type Output = "same" | "jpg" | "png" | "webp" | "avif";

/** Output when keeping the format: HEIC can only be read, so it becomes JPG. */
const sameAs = (from: FormatId): FormatId => (from === "heic" ? "jpg" : from);

/** Small secondary button (turn and flip). */
const orientButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-semibold transition duration-150 hover:border-brand hover:text-brand active:translate-y-px";

/** Longest side of the editing preview. */
const PREVIEW_SIDE = 1600;

type Ready = { status: "ready"; url: string; image: Size; orientation: Orientation };
type Preview = { status: "loading" } | Ready | { status: "error"; code: ApiErrorCode };

const sameOrientation = (a: Orientation, b: Orientation) => a.rotate === b.rotate && a.flipH === b.flipH && a.flipV === b.flipV;
const turnName = { 0: "none", 90: "right", 180: "half", 270: "left" } as const;

/** Box after one orientation step: the same region, or refitted when a turn breaks a fixed ratio. */
function boxAfter(step: OrientStep, rect: Rect, image: Size, aspect: AspectId): { rect: Rect; image: Size } {
  const o = stepOrientation(step);
  const next = orientedSize(image, o);
  const moved = orientRect(rect, image, o);
  const ratio = aspectRatio(aspect, next);
  const fixed = aspect !== "free" && aspect !== "original" && ratio !== 1;
  return { image: next, rect: fixed && o.rotate !== 0 && ratio ? fitAspect(next, ratio) : moved };
}

export default function CropImageTool() {
  const t = useTranslations("ImageTools");
  const tt = useTranslations("Tools.crop-image");
  const te = useTranslations("ApiErrors");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [aspect, setAspect] = useState<AspectId>("free");
  const [rect, setRect] = useState<Rect | null>(null);
  const [output, setOutput] = useState<Output>("same");
  const [orientation, setOrientation] = useState<Orientation>(UPRIGHT);
  const job = useRef<AbortController | null>(null);
  const shownFile = useRef<File | null>(null);
  // Box and size waiting for the turned preview (several clicks may pile up).
  const pending = useRef<{ orientation: Orientation; image: Size; rect: Rect } | null>(null);
  // Read when the preview arrives: the user may pick a ratio while it loads.
  const aspectNow = useRef(aspect);
  useEffect(() => {
    aspectNow.current = aspect;
  }, [aspect]);

  // A new file, or a new orientation: decode it in the worker for the preview and its real size.
  useEffect(() => {
    job.current?.abort();
    if (!file) {
      setPreview(null);
      return;
    }
    const from = formatFromExtension(file.name);
    const abort = new AbortController();
    job.current = abort;
    if (shownFile.current !== file) {
      // Turning keeps the current preview on screen until the new one is ready.
      shownFile.current = file;
      pending.current = null;
      setPreview({ status: "loading" });
      setRect(null);
    }
    (from
      ? previewImageFile({ input: file, from, maxSide: PREVIEW_SIDE, orientation }, { signal: abort.signal })
      : Promise.reject(new ConversionError("unsupportedFormat"))
    )
      .then((p) => {
        if (abort.signal.aborted) return;
        const image = { width: p.width, height: p.height };
        setPreview({ status: "ready", url: URL.createObjectURL(p.blob), image, orientation });
        setRect(pending.current?.rect ?? fitAspect(image, aspectRatio(aspectNow.current, image)));
        pending.current = null;
      })
      .catch((error) => !abort.signal.aborted && setPreview({ status: "error", code: errorCode(error) }));
    return () => abort.abort();
  }, [file, orientation]);

  const ready = preview?.status === "ready" ? preview : null;
  const ratio = ready ? aspectRatio(aspect, ready.image) : null;
  // The box and the preview match what will be cropped (not mid-turn).
  const settled = !!ready && sameOrientation(ready.orientation, orientation);

  // The preview URL lives as long as it is shown.
  const url = ready?.url;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  function chooseFile(next: File | null) {
    setFile(next);
    setOrientation(UPRIGHT);
  }

  function chooseAspect(id: AspectId) {
    setAspect(id);
    if (pending.current) pending.current.rect = fitAspect(pending.current.image, aspectRatio(id, pending.current.image));
    if (ready) setRect(fitAspect(ready.image, aspectRatio(id, ready.image)));
  }

  function turn(step: OrientStep) {
    if (!ready || !rect) return;
    const base = pending.current ?? { orientation: ready.orientation, image: ready.image, rect };
    const next = addStep(base.orientation, step);
    pending.current = { orientation: next, ...boxAfter(step, base.rect, base.image, aspect) };
    setOrientation(next);
  }

  async function process(signal: AbortSignal, onProgress: (p: number) => void): Promise<ShellOutput[]> {
    if (!file || !rect || !settled) throw new ConversionError("invalidRequest");
    const from = formatFromExtension(file.name);
    if (!from || !info.inputs.includes(from)) throw new ConversionError("unsupportedFormat");
    const to = output === "same" ? sameAs(from) : output;
    const out = await trackTool(
      "crop-image",
      { from, to, files: [file] },
      () => cropImageFile({ input: file, from, to, rect, orientation }, { signal, onProgress, timeoutMs: info.limits.timeoutMs }),
      (o) => o.buffer.byteLength,
    );
    const name = renameExtension(file.name, formats[to].extensions[0]!);
    return [
      {
        kind: "file",
        name,
        blob: new Blob([out.buffer], { type: formats[to].mime }),
        message: { ok: true, text: t("croppedTo", { name, size: `${out.width} × ${out.height}` }) },
      },
    ];
  }

  return (
    <ToolShell
      input={{ kind: "files", extensions, multiple: false, maxFileBytes: info.limits.maxFileBytes, ready: settled && !!rect }}
      actionLabel={tt("action")}
      onFilesChange={(files) => chooseFile(files[0] ?? null)}
      process={(_, { signal, onProgress }) => process(signal, onProgress)}
      options={
        file && (
          <div className="flex flex-col gap-4">
            <ChoiceGroup
              legend={t("cropAspect")}
              value={aspect}
              onChange={chooseAspect}
              options={aspectPresets.map((p) => ({
                value: p.id,
                label: p.id === "free" ? t("aspectFree") : p.id === "original" ? t("aspectOriginal") : p.id,
              }))}
            />
            {ready && rect && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">{t("cropOrientation")}</legend>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["left", "↺", t("cropRotateLeft")],
                      ["right", "↻", t("cropRotateRight")],
                      ["flipH", "⇆", t("flipH")],
                      ["flipV", "⇅", t("flipV")],
                    ] as const
                  ).map(([step, icon, label]) => (
                    <button key={step} type="button" onClick={() => turn(step)} className={orientButton}>
                      <span aria-hidden="true">{icon}</span>
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-muted" aria-live="polite">
                  {t("cropOrientationState", { turn: turnName[orientation.rotate], mirrored: orientation.flipH ? "yes" : "no" })}
                </p>
              </fieldset>
            )}
            {preview?.status === "loading" && <p className="text-sm text-muted">{t("cropLoading")}</p>}
            {preview?.status === "error" && <ToolAlert>{te(preview.code)}</ToolAlert>}
            {ready && rect && <CropEditor src={ready.url} image={ready.image} rect={rect} ratio={ratio} onChange={setRect} />}
            {ready && rect && (
              <p className="text-sm font-medium tabular-nums">
                {t("cropSize", { width: rect.width, height: rect.height, imageWidth: ready.image.width, imageHeight: ready.image.height })}
              </p>
            )}
            <ChoiceGroup
              legend={t("format")}
              value={output}
              onChange={setOutput}
              options={[
                { value: "same", label: t("formatSame") },
                { value: "jpg", label: "JPG" },
                { value: "png", label: "PNG" },
                { value: "webp", label: "WEBP" },
                { value: "avif", label: "AVIF" },
              ]}
            />
          </div>
        )
      }
    />
  );
}
