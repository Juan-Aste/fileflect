"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import {
  FALLBACK_BOX_HEIGHT,
  FALLBACK_FONT,
  HELVETICA_BOX_HEIGHT,
  helveticaEncodable,
  type PageBox,
  type Placement,
} from "@/lib/pdf/stamp-geometry";
import { usePdfPage, type RenderedPdfPage } from "./PdfFilePreview";

/** Text drawn on the preview, laid out with the same geometry as `src/lib/pdf/stamp.ts`. */
export interface StampMark {
  text: string;
  fontSize: number;
  bold: boolean;
  /** 0-1 RGB. */
  color: readonly [number, number, number];
  opacity: number;
  placements: Placement[];
}

/** Lays out the mark on the shown page; null leaves the page as it is. */
export type StampLayout = (page: PageBox & { index: number; pageCount: number }, measure: MeasureText) => StampMark | null;

/** Width and height (points) of the stamp box of a text, like the PDF draws it. */
export type MeasureText = (text: string, fontSize: number, bold: boolean) => { width: number; height: number };

// Helvetica's widths are Arial's (metric-compatible); the PDF uses the font itself.
const HELVETICA = `Helvetica, Arial, "Liberation Sans", "Nimbus Sans", sans-serif`;
const MEASURE_AT = 100;
let context: CanvasRenderingContext2D | null | undefined;

const fontFor = (text: string, size: number, bold: boolean) => {
  const encodable = helveticaEncodable(text);
  // Text Helvetica can't encode is drawn (bold) with the device's fonts, like the worker does.
  return { encodable, css: `${bold || !encodable ? "bold" : "normal"} ${size}px ${encodable ? HELVETICA : FALLBACK_FONT}` };
};

const measureText: MeasureText = (text, fontSize, bold) => {
  const { encodable, css } = fontFor(text, MEASURE_AT, bold);
  context ??= document.createElement("canvas").getContext("2d");
  let width = text.length * 0.6 * MEASURE_AT;
  if (context) {
    context.font = css;
    width = context.measureText(text).width;
  }
  // The worker's image of the text has a 1 px margin at 4×.
  return {
    width: (width * fontSize) / MEASURE_AT + (encodable ? 0 : 0.5),
    height: fontSize * (encodable ? HELVETICA_BOX_HEIGHT : FALLBACK_BOX_HEIGHT),
  };
};

const rgb = ([r, g, b]: readonly [number, number, number]) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

function Overlay({ page, mark }: { page: RenderedPdfPage; mark: StampMark }) {
  const { encodable, css } = fontFor(mark.text, mark.fontSize, mark.bold);
  const half = mark.fontSize * HELVETICA_BOX_HEIGHT * 0.5;
  return (
    <g data-testid="stamp-marks" fill={rgb(mark.color)} fillOpacity={mark.opacity} style={{ font: css }}>
      {mark.placements.map(({ cx, cy, angle }, i) => (
        // SVG's y axis points down; the PDF's (and the geometry's) up.
        <text
          key={i}
          transform={`translate(${cx} ${page.height - cy}) rotate(${-angle})`}
          textAnchor="middle"
          // Helvetica: the baseline is the bottom of the cap-height box; the image of other text is centered.
          {...(encodable ? { y: half } : { dominantBaseline: "central" })}
        >
          {mark.text}
        </text>
      ))}
    </g>
  );
}

/**
 * The page a stamp tool will change, with the stamp drawn over it as the
 * options change: an SVG over a thumbnail, without making the PDF.
 */
export default function PdfStampPreview({ file, pageIndex = () => 0, layout }: { file: File; pageIndex?: (pageCount: number) => number; layout: StampLayout }) {
  const t = useTranslations("PdfTools");
  const tu = useTranslations("ToolUi");
  const captionId = useId();
  const [pageCount, setPageCount] = useState<{ file: File; count: number } | null>(null);
  const count = pageCount?.file === file ? pageCount.count : 1;
  const index = pageIndex(count);
  const page = usePdfPage(file, index, 480);
  if (page && (pageCount?.file !== file || pageCount.count !== page.pageCount)) setPageCount({ file, count: page.pageCount });
  const mark = page ? layout({ width: page.width, height: page.height, index: page.index, pageCount: page.pageCount }, measureText) : null;

  return (
    <figure data-testid="stamp-preview" className="flex flex-col items-center gap-2">
      <div className="grid h-72 w-full max-w-60 place-items-center overflow-hidden rounded-lg border border-border bg-surface-2 p-2">
        {page ? (
          <svg
            role="img"
            aria-labelledby={captionId}
            viewBox={`0 0 ${page.width} ${page.height}`}
            className="h-full w-full"
            data-page={page.index + 1}
          >
            <image href={page.url} width={page.width} height={page.height} preserveAspectRatio="none" />
            {mark && <Overlay page={page} mark={mark} />}
          </svg>
        ) : page === null ? (
          <span role="img" aria-label={tu("noPreviewOf", { name: file.name })} className="grid place-items-center text-muted">
            <FileText aria-hidden="true" className="h-8 w-8" />
          </span>
        ) : (
          <FileText aria-hidden="true" className="h-8 w-8 animate-pulse text-muted motion-reduce:animate-none" />
        )}
      </div>
      <figcaption id={captionId} className="max-w-60 truncate text-center text-xs text-muted">
        {t("stampPreview", { name: file.name, page: (page?.index ?? index) + 1 })}
      </figcaption>
    </figure>
  );
}
