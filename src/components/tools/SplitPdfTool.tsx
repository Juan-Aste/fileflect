"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { splitPdfFile } from "@/lib/pdf/client";
import { pagesNotIn, parsePageRanges, rangeLabel } from "@/lib/pdf/ranges";
import { errorCode } from "@/lib/convert-error";
import type { ApiErrorCode } from "@/lib/api-errors";
import ToolAlert from "./ToolAlert";
import ChoiceGroup from "./ChoiceGroup";
import PrimaryButton from "./PrimaryButton";
import ProgressBar from "./ProgressBar";
import RangesInput from "./RangesInput";
import SinglePdfInput from "./SinglePdfInput";
import ToolResult from "./ToolResult";
import { usePdfThumbnails } from "./usePdfThumbnails";
import { useSinglePdf } from "./useSinglePdf";
import { trackTool } from "@/lib/stats-client";

type Mode = "each" | "ranges" | "extract";

const baseName = (name: string) => name.replace(/\.pdf$/i, "") || "document";

export default function SplitPdfTool() {
  const t = useTranslations("ToolUi");
  const tt = useTranslations("Tools.split-pdf");
  const te = useTranslations("ApiErrors");
  const pdf = useSinglePdf();
  const { thumbs, failed: thumbsFailed } = usePdfThumbnails(pdf.file);
  const [mode, setMode] = useState<Mode>("each");
  const [ranges, setRanges] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);

  const parsed = pdf.pages && mode !== "each" ? parsePageRanges(ranges, pdf.pages) : null;
  const groups: number[][] | null =
    pdf.pages === null
      ? null
      : mode === "each"
        ? Array.from({ length: pdf.pages }, (_, i) => [i])
        : mode === "extract" && parsed
          ? [parsed.flat()]
          : parsed;

  const leftOut = groups && pdf.pages ? pagesNotIn(groups, pdf.pages) : [];
  const total = pdf.pages ?? 0;
  const loaded = thumbs.filter(Boolean).length;

  async function run() {
    if (!pdf.file || !groups) return;
    setFailed(null);
    setProgress(0);
    try {
      const base = baseName(pdf.file.name);
      const file = pdf.file;
      const outputs = await trackTool(
        "split-pdf",
        { from: "pdf", to: "pdf", files: [file] },
        () => splitPdfFile(file, groups, setProgress),
        (parts) => parts.reduce((sum, b) => sum + b.size, 0),
      );
      if (outputs.length === 1) {
        setResult({ blob: outputs[0], name: `${base}-${rangeLabel(groups[0])}.pdf` });
      } else {
        const { zipBlobs } = await import("@/lib/zip");
        const files = outputs.map((blob, i) => ({ blob, name: `${base}-${rangeLabel(groups[i])}.pdf` }));
        setResult({ blob: await zipBlobs(files), name: `${base}.zip` });
      }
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
        blob={result.blob}
        filename={result.name}
        onReset={() => {
          setResult(null);
          pdf.clear();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SinglePdfInput pdf={pdf} />
      {pdf.pages !== null && (
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface shadow-card p-4 sm:p-6">
          <ChoiceGroup
            legend={t("splitMode")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "each", label: t("splitEach") },
              { value: "ranges", label: t("splitRanges") },
              { value: "extract", label: t("splitExtract") },
            ]}
          />
          {mode !== "each" && (
            <RangesInput
              value={ranges}
              onChange={setRanges}
              valid={Boolean(parsed)}
              pageCount={pdf.pages}
            />
          )}
          {/* Preview (phase 20.2b): the pages of each resulting PDF, so the cuts show before downloading. */}
          {!thumbsFailed && (
            <section aria-labelledby="split-preview" className="flex flex-col gap-3 border-t border-border pt-4">
              <h3 id="split-preview" className="text-sm font-semibold">
                {groups ? t("splitPreview") : t("splitFilePages")}
              </h3>
              {loaded < total && <ProgressBar value={loaded / (total || 1)} label={t("loadingPages")} />}
              <ol className="flex flex-col gap-3">
                {(groups ?? [Array.from({ length: total }, (_, i) => i)]).map((group, g) => (
                  <li
                    key={g}
                    data-testid="split-part"
                    className={groups ? "rounded-xl border border-border bg-background p-2" : undefined}
                  >
                    {groups && (
                      <p className="px-1 pb-2 text-xs font-medium">{t("splitPart", { n: g + 1, count: group.length })}</p>
                    )}
                    <PageRow pages={group} thumbs={thumbs} />
                  </li>
                ))}
              </ol>
              {leftOut.length > 0 && (
                <div data-testid="split-left-out" className="rounded-xl border border-dashed border-border p-2">
                  <p className="px-1 pb-2 text-xs font-medium">{t("splitLeftOut", { count: leftOut.length })}</p>
                  <PageRow pages={leftOut} thumbs={thumbs} dim />
                </div>
              )}
            </section>
          )}
          {progress !== null && <ProgressBar value={progress} label={t("working")} />}
          {failed && (
            <ToolAlert>
              {te(failed)}
            </ToolAlert>
          )}
          <PrimaryButton onClick={run} disabled={!groups || progress !== null}>
            {progress !== null ? t("working") : tt("action")}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}

/** Small thumbnails of some pages (0-based), each with its number. */
function PageRow({ pages, thumbs, dim = false }: { pages: readonly number[]; thumbs: (string | undefined)[]; dim?: boolean }) {
  const t = useTranslations("ToolUi");
  return (
    <ul className="flex flex-wrap gap-2">
      {pages.map((index, k) => {
        const n = index + 1;
        return (
          <li key={k} className="flex w-14 flex-col items-center gap-1">
            <span
              className={`grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-md bg-surface-2${dim ? " opacity-40" : ""}`}
            >
              {thumbs[index] ? (
                // eslint-disable-next-line @next/next/no-img-element -- local blob URL
                <img src={thumbs[index]} alt={t("pageLabel", { n })} className="max-h-full max-w-full shadow" />
              ) : null}
            </span>
            <span className="text-xs tabular-nums text-muted" aria-hidden={Boolean(thumbs[index])}>
              {n}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
