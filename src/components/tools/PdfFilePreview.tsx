"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { FileImage, FileText } from "lucide-react";
import { serialQueue } from "@/lib/concurrency";
import { ConversionError } from "@/lib/convert-error";

/** pdf.js renders one first page at a time across every preview on the page. */
const enqueue = serialQueue();

const boxes = {
  sm: { box: "h-14 w-11", icon: "h-5 w-5", width: 96 },
  lg: { box: "h-32 w-24", icon: "h-8 w-8", width: 192 },
} as const;

export type ThumbSize = keyof typeof boxes;

/** A page rendered as a thumbnail, with its visible size in points (after /Rotate). */
export interface RenderedPdfPage {
  url: string;
  width: number;
  height: number;
  /** The page shown (the last one when the PDF has fewer pages than asked). */
  index: number;
  pageCount: number;
}

/**
 * A thumbnail of one page of a PDF (0-based), `pixelWidth` pixels wide:
 * undefined while rendering (or without a file), null when it can't be drawn
 * (an open password, a damaged file). pdf.js loads only once there is a file.
 */
export function usePdfPage(file: Blob | null, index: number, pixelWidth: number) {
  const [shown, setShown] = useState<{ file: Blob; index: number; width: number; page: RenderedPdfPage | null } | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let url: string | null = null;
    enqueue(async (): Promise<RenderedPdfPage | null> => {
      if (cancelled) return null;
      const { openPdf, pageThumbnail } = await import("@/lib/pdf/render");
      const doc = await openPdf(file);
      try {
        const shownIndex = Math.max(0, Math.min(index, doc.numPages - 1));
        const { width, height } = (await doc.getPage(shownIndex + 1)).getViewport({ scale: 1 });
        return { url: await pageThumbnail(doc, shownIndex, pixelWidth), width, height, index: shownIndex, pageCount: doc.numPages };
      } finally {
        await doc.loadingTask.destroy();
      }
    })
      .catch((error: unknown) => {
        // A PDF with an open password simply has no preview.
        if (!(error instanceof ConversionError && error.code === "pdfPasswordRequired")) console.error(error);
        return null;
      })
      .then((page) => {
        if (cancelled) {
          if (page) URL.revokeObjectURL(page.url);
          return;
        }
        url = page?.url ?? null;
        setShown({ file, index, width: pixelWidth, page });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, index, pixelWidth]);

  return file && shown?.file === file && shown.index === index && shown.width === pixelWidth ? shown.page : undefined;
}

/**
 * A thumbnail URL of the first page of a PDF: undefined while rendering (or
 * without a file), null when it can't be drawn (an open password, a damaged
 * file). pdf.js loads only once there is a file.
 */
export function usePdfFirstPage(file: Blob | null, size: ThumbSize = "sm") {
  const page = usePdfPage(file, 0, boxes[size].width);
  return page === undefined ? undefined : (page?.url ?? null);
}

/**
 * The box of a file thumbnail, the same size before and after it renders (no
 * layout shift): the picture once it's there, a file icon while it renders,
 * and a labelled icon when there is no picture.
 */
export function FileThumb({
  url,
  name,
  size = "sm",
  image = false,
  rotation = 0,
}: {
  url: string | null | undefined;
  name: string;
  size?: ThumbSize;
  /** The thumbnail is a picture file (not the first page of a PDF). */
  image?: boolean;
  /** Clockwise turn shown on the picture, in degrees. */
  rotation?: 0 | 90 | 180 | 270;
}) {
  const t = useTranslations("ToolUi");
  const { box, icon } = boxes[size];
  const Icon = image ? FileImage : FileText;
  return (
    <span className={`grid ${box} shrink-0 place-items-center overflow-hidden rounded-md bg-surface-2 text-muted`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL
        <img
          src={url}
          alt={t(image ? "imagePreviewOf" : "firstPageOf", { name })}
          draggable={false}
          // Turned 90°/270°, the picture's box is sideways: swap the limits so it still fits.
          className={`${rotation === 90 || rotation === 270 ? "max-h-11 max-w-14" : "max-h-full max-w-full"} shadow transition-transform motion-reduce:transition-none`}
          style={rotation ? { transform: `rotate(${rotation}deg)` } : undefined}
        />
      ) : url === null ? (
        <span role="img" aria-label={t("noPreviewOf", { name })} className="grid place-items-center">
          <Icon aria-hidden="true" className={icon} />
        </span>
      ) : (
        <Icon aria-hidden="true" className={`${icon} animate-pulse motion-reduce:animate-none`} />
      )}
    </span>
  );
}

/** The first page of a picked or produced PDF, as a thumbnail. */
export default function PdfFilePreview({ file, name, size = "sm" }: { file: Blob; name: string; size?: ThumbSize }) {
  return <FileThumb url={usePdfFirstPage(file, size)} name={name} size={size} />;
}
