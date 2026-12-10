"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropzone from "@/components/converter/Dropzone";
import { mergePdfFiles } from "@/lib/pdf/client";
import { errorCode } from "@/lib/convert-error";
import type { ApiErrorCode } from "@/lib/api-errors";
import ToolAlert from "./ToolAlert";
import FileList from "./FileList";
import ProgressBar from "./ProgressBar";
import ToolResult from "./ToolResult";
import PdfUnlockForm from "./PdfUnlockForm";
import { usePdfFirstPages } from "./usePdfFirstPages";
import { openLockedPdf, usePdfLocks } from "./usePdfLocks";
import { useToolFiles } from "./useToolFiles";
import { buttonPrimary } from "@/components/ui/styles";
import { trackTool } from "@/lib/stats-client";

const ACCEPTED = ["pdf"] as const;

export default function MergePdfTool() {
  const t = useTranslations("ToolUi");
  const tt = useTranslations("Tools.merge-pdf");
  const te = useTranslations("ApiErrors");
  const { files, ready, detecting, add, remove, move, reorder, clear, replace } = useToolFiles(ACCEPTED);
  // Phase 20.4d: a file with an open password is opened here, with its own form.
  const locks = usePdfLocks(files);
  const locked = files.filter((f) => locks.get(f.id) === "locked");
  const blocked = files.some((f) => locks.get(f.id) !== "ok" && f.format !== null);
  // Preview (phase 20.2b): the first page of each file, in merge order.
  const thumbs = usePdfFirstPages(files);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);

  async function run() {
    setFailed(null);
    setProgress(0);
    try {
      const inputs = ready.map((f) => f.file);
      setResult(
        await trackTool("merge-pdf", { from: "pdf", to: "pdf", files: inputs }, () => mergePdfFiles(inputs, setProgress), (b) => b.size),
      );
    } catch (error) {
      console.error(error);
      setFailed(errorCode(error));
    } finally {
      setProgress(null);
    }
  }

  if (result) {
    return (
      <ToolResult
        blob={result}
        filename="fileflect-merged.pdf"
        onReset={() => {
          setResult(null);
          clear();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Dropzone onFiles={add} compact={files.length > 0} accept="application/pdf,.pdf" />
      {files.length > 0 && (
        <div className="rounded-2xl border border-border bg-surface shadow-card p-4 sm:p-6">
          {files.length > 1 && <p className="text-sm text-muted">{t("dragFilesHint")}</p>}
          <FileList
            files={files}
            onRemove={remove}
            onMove={move}
            onReorder={reorder}
            thumbs={thumbs}
            rejectLabel={t("onlyPdf")}
          />
          {locked.map((f) => (
            <PdfUnlockForm key={f.id} name={f.file.name} onUnlock={async (password) => replace(f.id, await openLockedPdf(f.file, password))} />
          ))}
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
            {progress !== null && <ProgressBar value={progress} label={t("working")} />}
            {failed && (
              <ToolAlert>
                {te(failed)}
              </ToolAlert>
            )}
            {ready.length < 2 && !detecting && <p className="text-sm text-muted">{t("needMore", { count: 2 })}</p>}
            <button
              type="button"
              onClick={run}
              disabled={ready.length < 2 || detecting || blocked || progress !== null}
              className={`self-start ${buttonPrimary}`}
            >
              {progress !== null ? t("working") : tt("action")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
