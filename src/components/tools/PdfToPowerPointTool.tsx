"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { conversionSlug } from "@/config/conversion-pages";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { ConversionError, errorCode, unexpectedErrorCode } from "@/lib/convert-error";
import { quantizedPng } from "@/lib/image/png-indexed";
import { choosePageFormat, PAGE_PALETTE_COLORS } from "@/lib/pdf/page-format";
import { buildPptx, type SlideImage } from "@/lib/pdf/pptx";
import { estimatePptxMb, PPTX_WARN_PAGES } from "@/lib/pdf/pptx-estimate";
import { canvasToBlob, openPdf, renderPage } from "@/lib/pdf/render";
import { trackTool } from "@/lib/stats-client";
import ChoiceGroup from "./ChoiceGroup";
import PdfFilePreview from "./PdfFilePreview";
import { GALLERY_LIMIT } from "./shell/OutputGallery";
import ToolShell from "./shell/ToolShell";
import type { ShellOutput } from "./shell/state";

type Quality = "standard" | "high";
/** Pictures sharp enough to project and zoom: 150 DPI, or 220 DPI for small print and drawings. */
const DPI: Record<Quality, number> = { standard: 150, high: 220 };
const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** JPEG quality for pages with photos or gradients (phase 22.9: q0.9 doubled the size for no visible gain). */
const JPEG_QUALITY = 0.78;

/**
 * A rendered page as the slide's picture: pages of few colors (text, flat
 * drawings) as a 16-color palette PNG, the rest as JPEG.
 */
async function slidePicture(canvas: HTMLCanvasElement): Promise<{ data: Uint8Array; format: "png" | "jpeg" }> {
  const image = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  if (choosePageFormat(image) === "png")
    return { data: new Uint8Array(await quantizedPng(image, PAGE_PALETTE_COLORS)), format: "png" };
  const blob = await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
  return { data: new Uint8Array(await blob.arrayBuffer()), format: "jpeg" };
}

const deckName = (name: string) =>
  `${name.replace(/\.pdf$/i, "") || "presentation"}.pptx`;

/** A small picture of a rendered slide for the preview, so the full-size canvas can be freed. */
async function slideThumb(source: HTMLCanvasElement): Promise<Blob> {
  const scale = Math.min(1, 240 / source.width);
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(source.width * scale));
  small.height = Math.max(1, Math.round(source.height * scale));
  small.getContext("2d")!.drawImage(source, 0, 0, small.width, small.height);
  const blob = await canvasToBlob(small, "image/jpeg", 0.8);
  small.width = small.height = 0;
  return blob;
}

/** PDF → PPTX in the browser: every page rendered by pdf.js as a picture on its own slide. */
export default function PdfToPowerPointTool() {
  const t = useTranslations("PdfPptTool");
  const tt = useTranslations("Tools.pdf-to-powerpoint");
  const tu = useTranslations("ToolUi");
  const locale = useLocale() as Locale;
  const [quality, setQuality] = useState<Quality>("standard");
  const [picked, setPicked] = useState<File[]>([]);
  const [pages, setPages] = useState(0);

  // Count the pages of the picked files (cheap: nothing is rendered) to warn about the size of long decks.
  useEffect(() => {
    let cancelled = false;
    setPages(0);
    (async () => {
      let total = 0;
      for (const file of picked) {
        try {
          const doc = await openPdf(file);
          total += doc.numPages;
          void doc.loadingTask.destroy();
        } catch {
          // Damaged or locked: the run (or the unlock step) reports it.
        }
      }
      if (!cancelled) setPages(total);
    })();
    return () => {
      cancelled = true;
    };
  }, [picked]);
  const estimate = pages >= PPTX_WARN_PAGES ? estimatePptxMb(pages, quality === "high") : null;

  return (
    <ToolShell
      unlockPdf
      input={{ kind: "files", extensions: ["pdf"], multiple: true }}
      actionLabel={tt("action")}
      zipName="fileflect-pptx.zip"
      onFilesChange={setPicked}
      filePreview={(file) => <PdfFilePreview file={file} name={file.name} />}
      options={
        <div className="flex flex-col gap-3">
          <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
            {t("imagesNote")}{" "}
            <Link
              href={`/${conversionSlug({ from: "pdf", to: "docx" }, locale)}`}
              className="font-medium text-brand underline-offset-2 hover:underline"
            >
              {t("wordLink")}
            </Link>
          </p>
          {estimate && (
            <p role="status" className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
              {t("sizeWarning", { pages, min: estimate.min, max: estimate.max })}
            </p>
          )}
          <ChoiceGroup
            legend={t("quality")}
            value={quality}
            onChange={setQuality}
            options={[
              { value: "standard", label: t("standard") },
              { value: "high", label: t("high") },
            ]}
          />
        </div>
      }
      process={async ({ files }, { signal, onProgress }) => {
        const outputs: ShellOutput[] = [];
        for (const [f, file] of files.entries()) {
          let gallery: { blob: Blob; alt: string }[] = [];
          let pageCount = 0;
          try {
            const deck = await trackTool(
              "pdf-to-powerpoint",
              { from: "pdf", to: "pptx", files: [file] },
              async () => {
                const doc = await openPdf(file).catch((error: unknown) => {
                  // Anything pdf.js can't parse (a password is its own message) means a damaged file.
                  // A lost connection or a browser limit keeps its own message.
                  throw error instanceof ConversionError || unexpectedErrorCode(error) !== "conversionFailed" ? error : new ConversionError("fileDamaged");
                });
                try {
                  const slides: SlideImage[] = [];
                  gallery = [];
                  pageCount = doc.numPages;
                  for (let i = 0; i < doc.numPages; i++) {
                    if (signal.aborted)
                      throw new ConversionError("jobCancelled");
                    const { width, height } = (
                      await doc.getPage(i + 1)
                    ).getViewport({ scale: 1 });
                    const canvas = await renderPage(doc, i, {
                      scale: DPI[quality] / 72,
                      maxSide: 4000,
                    });
                    const picture = await slidePicture(canvas);
                    // Free the bitmap right away: long PDFs would otherwise pile up.
                    if (gallery.length < GALLERY_LIMIT) gallery.push({ blob: await slideThumb(canvas), alt: files.length > 1 ? `${deckName(file.name)} · ${tu("pageLabel", { n: i + 1 })}` : tu("pageLabel", { n: i + 1 }) });
                    canvas.width = canvas.height = 0;
                    slides.push({ ...picture, width, height });
                    onProgress((f + (i + 1) / doc.numPages) / files.length);
                  }
                  return buildPptx(slides, {
                    title: file.name.replace(/\.pdf$/i, ""),
                    slideName: tu("pageLabel", { n: "" }).trim(),
                  });
                } finally {
                  await doc.loadingTask.destroy();
                }
              },
              (bytes) => bytes.length,
            );
            outputs.push({
              kind: "file",
              name: deckName(file.name),
              blob: new Blob([deck.slice().buffer], { type: PPTX_MIME }),
              gallery,
              galleryTotal: pageCount,
            });
          } catch (error) {
            if (signal.aborted) throw error;
            console.error(error);
            outputs.push({
              kind: "error",
              name: file.name,
              code: errorCode(error),
            });
          }
        }
        return outputs;
      }}
    />
  );
}
