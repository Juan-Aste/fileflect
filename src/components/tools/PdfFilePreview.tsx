"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { serialQueue } from "@/lib/concurrency";
import { ConversionError } from "@/lib/convert-error";

/** pdf.js renders one first page at a time across every preview on the page. */
const enqueue = serialQueue();

const boxes = {
  sm: { box: "h-14 w-11", icon: "h-5 w-5", width: 96 },
  lg: { box: "h-32 w-24", icon: "h-8 w-8", width: 192 },
} as const;

export type ThumbSize = keyof typeof boxes;

/**
 * A thumbnail URL of the first page of a PDF: undefined while rendering (or
 * without a file), null when it can't be drawn (an open password, a damaged
 * file). pdf.js loads only once there is a file.
 */
export function usePdfFirstPage(file: Blob | null, size: ThumbSize = "sm") {
  const width = boxes[size].width;
  const [shown, setShown] = useState<{ file: Blob; url: string | null } | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let url: string | null = null;
    enqueue(async () => {
      if (cancelled) return null;
      const { openPdf, pageThumbnail } = await import("@/lib/pdf/render");
      const doc = await openPdf(file);
      try {
        return await pageThumbnail(doc, 0, width);
      } finally {
        await doc.loadingTask.destroy();
      }
    })
      .catch((error: unknown) => {
        // A PDF with an open password simply has no preview.
        if (!(error instanceof ConversionError && error.code === "pdfPasswordRequired")) console.error(error);
        return null;
      })
      .then((rendered) => {
        if (cancelled) {
          if (rendered) URL.revokeObjectURL(rendered);
          return;
        }
        url = rendered;
        setShown({ file, url: rendered });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, width]);

  return file && shown?.file === file ? shown.url : undefined;
}

/**
 * The box of a file thumbnail, the same size before and after it renders (no
 * layout shift): the picture once it's there, a file icon while it renders,
 * and a labelled icon when there is no picture.
 */
export function FileThumb({ url, name, size = "sm" }: { url: string | null | undefined; name: string; size?: ThumbSize }) {
  const t = useTranslations("ToolUi");
  const { box, icon } = boxes[size];
  return (
    <span className={`grid ${box} shrink-0 place-items-center overflow-hidden rounded-md bg-surface-2 text-muted`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL
        <img src={url} alt={t("firstPageOf", { name })} draggable={false} className="max-h-full max-w-full shadow" />
      ) : url === null ? (
        <span role="img" aria-label={t("noPreviewOf", { name })} className="grid place-items-center">
          <FileText aria-hidden="true" className={icon} />
        </span>
      ) : (
        <FileText aria-hidden="true" className={`${icon} animate-pulse motion-reduce:animate-none`} />
      )}
    </span>
  );
}

/** The first page of a picked or produced PDF, as a thumbnail. */
export default function PdfFilePreview({ file, name, size = "sm" }: { file: Blob; name: string; size?: ThumbSize }) {
  return <FileThumb url={usePdfFirstPage(file, size)} name={name} size={size} />;
}
