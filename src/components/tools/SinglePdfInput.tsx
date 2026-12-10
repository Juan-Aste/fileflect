"use client";

import { useTranslations } from "next-intl";
import Dropzone from "@/components/converter/Dropzone";
import ToolAlert from "./ToolAlert";
import FileList from "./FileList";
import PdfUnlockForm from "./PdfUnlockForm";
import type { useSinglePdf } from "./useSinglePdf";
import { usePdfFirstPages } from "./usePdfFirstPages";
import type { ToolFile } from "./useToolFiles";

const NONE: ToolFile[] = [];

/**
 * Dropzone + selected file row + page count for single-PDF tools; with
 * `thumbnail`, the row shows the file's first page (pdf.js loads only then).
 * A PDF with an open password gets a password form here (useSinglePdf.unlock).
 */
export default function SinglePdfInput({ pdf, thumbnail = false }: { pdf: ReturnType<typeof useSinglePdf>; thumbnail?: boolean }) {
  const t = useTranslations("ToolUi");
  const thumbs = usePdfFirstPages(thumbnail ? pdf.files : NONE);
  return (
    <>
      <Dropzone onFiles={pdf.pick} compact={pdf.files.length > 0} accept="application/pdf,.pdf" multiple={false} />
      {pdf.files.length > 0 && (
        <div className="rounded-2xl border border-border bg-surface shadow-card px-4 sm:px-6">
          <FileList files={pdf.files} onRemove={pdf.remove} rejectLabel={t("onlyPdf")} thumbs={thumbnail ? thumbs : undefined} />
          {pdf.pages !== null && <p className="pb-3 text-sm text-muted">{t("pages", { count: pdf.pages })}</p>}
          {pdf.locked && <PdfUnlockForm onUnlock={pdf.unlock} />}
          {pdf.broken && (
            <ToolAlert className="mb-3">
              {t("brokenPdf")}
            </ToolAlert>
          )}
        </div>
      )}
    </>
  );
}
