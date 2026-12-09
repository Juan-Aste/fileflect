"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { PageSpec } from "@/lib/pdf/ops";
import { movePage, removePage, rotatePage } from "@/lib/pdf/page-layout";

const pageButton =
  "grid h-7 w-7 place-items-center rounded-md text-sm text-muted hover:bg-brand-soft hover:text-foreground disabled:opacity-30";

interface Props {
  /** The pages in their new order, with each page's extra rotation. */
  pages: readonly PageSpec[];
  onChange: (pages: PageSpec[]) => void;
  /** Thumbnail URL of each source page, when rendered. */
  thumbs: readonly (string | null | undefined)[];
  /** Source pages to flag (e.g. pages with edits), read out with `markedLabel`. */
  marked?: ReadonlySet<number>;
  markedLabel?: string;
}

/**
 * Thumbnails to reorder (drag or arrows), rotate and delete pages. Cards are
 * numbered by their source page, so a moved page keeps its number.
 */
export default function PageGrid({ pages, onChange, thumbs, marked, markedLabel }: Props) {
  const t = useTranslations("ToolUi");
  const [dragged, setDragged] = useState<number | null>(null);
  const move = (from: number, to: number) => onChange(movePage(pages, from, to));

  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {pages.map((spec, i) => {
        const n = spec.index + 1;
        const flagged = marked?.has(spec.index);
        return (
          <li
            key={spec.index}
            draggable
            onDragStart={(e) => {
              // Firefox only starts a drag when data is set.
              e.dataTransfer.setData("text/plain", String(i));
              e.dataTransfer.effectAllowed = "move";
              setDragged(i);
            }}
            onDragEnd={() => setDragged(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragged !== null) move(dragged, i);
              setDragged(null);
            }}
            className={`relative flex cursor-grab flex-col items-center gap-2 rounded-xl border bg-background p-2 ${
              dragged === i ? "border-brand opacity-50" : "border-border"
            }`}
          >
            <div className="grid aspect-[3/4] w-full place-items-center overflow-hidden">
              {thumbs[spec.index] ? (
                // eslint-disable-next-line @next/next/no-img-element -- local blob URL
                <img
                  src={thumbs[spec.index]!}
                  alt={t("pageLabel", { n })}
                  draggable={false}
                  style={{ transform: `rotate(${spec.rotation}deg)` }}
                  className="max-h-full max-w-full shadow transition-transform"
                />
              ) : (
                <span className="text-sm text-muted">{t("pageLabel", { n })}</span>
              )}
            </div>
            <span className="text-xs font-medium">{n}</span>
            {flagged && (
              <>
                <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-brand-solid" />
                {markedLabel && <span className="sr-only">{markedLabel}</span>}
              </>
            )}
            <div className="flex gap-1">
              <button
                type="button"
                className={pageButton}
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
                aria-label={t("movePageLeft", { n })}
              >
                ←
              </button>
              <button
                type="button"
                className={pageButton}
                onClick={() => onChange(rotatePage(pages, i))}
                aria-label={t("rotatePage", { n })}
              >
                ↻
              </button>
              <button
                type="button"
                className={pageButton}
                disabled={pages.length === 1}
                onClick={() => onChange(removePage(pages, i))}
                aria-label={t("deletePage", { n })}
              >
                🗑
              </button>
              <button
                type="button"
                className={pageButton}
                disabled={i === pages.length - 1}
                onClick={() => move(i, i + 1)}
                aria-label={t("movePageRight", { n })}
              >
                →
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
