"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropzone from "@/components/converter/Dropzone";
import { formats, type FormatId } from "@/config/formats";
import type { ApiErrorCode } from "@/lib/api-errors";
import { errorCode, InputFileError } from "@/lib/convert-error";
import { imagesToPdfFile } from "@/lib/pdf/client";
import type { PageSize } from "@/lib/pdf/ops";
import ToolAlert from "./ToolAlert";
import ChoiceGroup from "./ChoiceGroup";
import FileList from "./FileList";
import PrimaryButton from "./PrimaryButton";
import ProgressBar from "./ProgressBar";
import ToolResult from "./ToolResult";
import { useImageThumbs } from "./useImageThumbs";
import { useToolFiles } from "./useToolFiles";
import { trackTool } from "@/lib/stats-client";

const ACCEPTED = (Object.keys(formats) as FormatId[]).filter((f) => formats[f].category === "image");
type Turn = 0 | 90 | 180 | 270;
const MARGINS = { none: 0, small: 18, large: 42 } as const;

export default function ImagesToPdfTool() {
  const t = useTranslations("ToolUi");
  const tt = useTranslations("Tools.images-to-pdf");
  const te = useTranslations("ApiErrors");
  const { files, ready, detecting, add, remove, move, clear } = useToolFiles(ACCEPTED);
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  const [margin, setMargin] = useState<keyof typeof MARGINS>("small");
  const thumbs = useImageThumbs(files);
  // Clockwise turn per file id, applied on the PDF page (the picture is not re-encoded).
  const [turns, setTurns] = useState<Record<string, Turn>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [failure, setFailure] = useState<{ code: ApiErrorCode; file?: string } | null>(null);

  async function run() {
    setFailure(null);
    setProgress(0);
    try {
      const inputs = ready.map((f) => ({ file: f.file, format: f.format as FormatId, rotation: turns[f.id] ?? 0 }));
      setResult(
        await trackTool(
          "images-to-pdf",
          { from: inputs[0].format, to: "pdf", files: inputs.map((i) => i.file) },
          () => imagesToPdfFile(inputs, { pageSize, margin: MARGINS[margin] }, setProgress),
          (b) => b.size,
        ),
      );
    } catch (error) {
      console.error(error);
      const file = error instanceof InputFileError ? ready[error.index]?.file.name : undefined;
      setFailure({ code: errorCode(error), file });
    } finally {
      setProgress(null);
    }
  }

  if (result) {
    return (
      <ToolResult
        blob={result}
        filename={ready.length === 1 ? ready[0].file.name.replace(/\.[^.]+$/, "") + ".pdf" : "fileflect-images.pdf"}
        onReset={() => {
          setResult(null);
          setTurns({});
          clear();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Dropzone onFiles={add} compact={files.length > 0} accept="image/*,.heic,.heif" />
      {files.length > 0 && (
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface shadow-card p-4 sm:p-6">
          <FileList
            files={files}
            onRemove={remove}
            onMove={move}
            thumbs={thumbs}
            imageThumbs
            rotations={turns}
            onRotate={(id) => setTurns((prev) => ({ ...prev, [id]: (((prev[id] ?? 0) + 90) % 360) as Turn }))}
            rejectLabel={t("onlyImages")}
          />
          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <ChoiceGroup
              legend={t("pageSize")}
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: "a4", label: t("pageA4") },
                { value: "letter", label: t("pageLetter") },
                { value: "fit", label: t("pageFit") },
              ]}
            />
            <ChoiceGroup
              legend={t("margin")}
              value={margin}
              onChange={setMargin}
              options={[
                { value: "none", label: t("marginNone") },
                { value: "small", label: t("marginSmall") },
                { value: "large", label: t("marginLarge") },
              ]}
            />
            {progress !== null && <ProgressBar value={progress} label={t("working")} />}
            {failure && (
              <ToolAlert>
                {failure.file ? `${failure.file}: ${te(failure.code)}` : te(failure.code)}
              </ToolAlert>
            )}
            {!ready.length && !detecting && <p className="text-sm text-muted">{t("needOne")}</p>}
            <PrimaryButton onClick={run} disabled={!ready.length || detecting || progress !== null}>
              {progress !== null ? t("working") : tt("action")}
            </PrimaryButton>
          </div>
        </div>
      )}
    </div>
  );
}
