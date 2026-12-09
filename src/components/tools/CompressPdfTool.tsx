"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { formatBytes, formatPercent } from "@/lib/format";
import { compressPdfFile } from "@/lib/pdf/client";
import type { CompressionLevel } from "@/lib/pdf/compress";
import { errorCode } from "@/lib/convert-error";
import type { ApiErrorCode } from "@/lib/api-errors";
import ToolAlert from "./ToolAlert";
import ChoiceGroup from "./ChoiceGroup";
import PrimaryButton from "./PrimaryButton";
import PdfFilePreview from "./PdfFilePreview";
import ProgressBar from "./ProgressBar";
import SinglePdfInput from "./SinglePdfInput";
import ToolResult from "./ToolResult";
import { useSinglePdf } from "./useSinglePdf";
import { trackTool } from "@/lib/stats-client";

export default function CompressPdfTool() {
  const t = useTranslations("ToolUi");
  const tt = useTranslations("Tools.compress-pdf");
  const te = useTranslations("ApiErrors");
  const locale = useLocale() as Locale;
  const pdf = useSinglePdf();
  const [level, setLevel] = useState<CompressionLevel>("recommended");
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);

  async function run() {
    if (!pdf.file) return;
    setFailed(null);
    setProgress(0);
    try {
      const file = pdf.file;
      const { blob } = await trackTool(
        "compress-pdf",
        { from: "pdf", to: "pdf", files: [file] },
        () => compressPdfFile(file, level, setProgress),
        (r) => r.blob.size,
      );
      setResult(blob);
    } catch (error) {
      console.error(error);
      setFailed(errorCode(error));
    } finally {
      setProgress(null);
    }
  }

  if (result && pdf.file) {
    const before = pdf.file.size;
    const saved = 1 - result.size / before;
    const filename = pdf.file.name.replace(/(\.pdf)?$/i, "-compressed.pdf");
    return (
      <ToolResult
        blob={result}
        filename={filename}
        preview={
          <div className="flex items-center gap-4">
            <PdfFilePreview file={result} name={filename} size="lg" />
            <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-left text-sm">
              <dt className="text-muted">{t("before")}</dt>
              <dd className="font-medium tabular-nums">{formatBytes(before, locale)}</dd>
              <dt className="text-muted">{t("after")}</dt>
              <dd className="font-medium tabular-nums">{formatBytes(result.size, locale)}</dd>
            </dl>
          </div>
        }
        note={
          saved > 0.01 ? (
            <span className="text-success">{t("reducedBy", { percent: formatPercent(saved, locale) })}</span>
          ) : (
            t("alreadyOptimized")
          )
        }
        onReset={() => {
          setResult(null);
          pdf.clear();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SinglePdfInput pdf={pdf} thumbnail />
      {pdf.pages !== null && (
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface shadow-card p-4 sm:p-6">
          <ChoiceGroup
            legend={t("level")}
            value={level}
            onChange={setLevel}
            options={[
              { value: "low", label: t("levelLow") },
              { value: "recommended", label: t("levelRecommended") },
              { value: "strong", label: t("levelStrong") },
            ]}
          />
          {progress !== null && <ProgressBar value={progress} label={t("working")} />}
          {failed && (
            <ToolAlert>
              {te(failed)}
            </ToolAlert>
          )}
          <PrimaryButton onClick={run} disabled={progress !== null}>
            {progress !== null ? t("working") : tt("action")}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
