"use client";

import { useState, type DragEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FileImage,
  FileText,
  RotateCw,
  X,
} from "lucide-react";
import { formats } from "@/config/formats";
import type { Locale } from "@/i18n/routing";
import { formatBytes } from "@/lib/format";
import { FileThumb } from "./PdfFilePreview";
import type { ToolFile } from "./useToolFiles";

interface Props {
  files: ToolFile[];
  onRemove: (id: string) => void;
  /** Shows reorder buttons when given. */
  onMove?: (id: string, delta: number) => void;
  /** Makes the rows draggable: moves the row at `from` to `to`. */
  onReorder?: (from: number, to: number) => void;
  /** A thumbnail per file id (undefined while rendering, null if none), shown instead of the icon. */
  thumbs?: Record<string, string | null | undefined>;
  /** The thumbnails show picture files, not PDF pages. */
  imageThumbs?: boolean;
  /** Shows a turn-90° button per row, with the clockwise turn already applied per file id. */
  onRotate?: (id: string) => void;
  rotations?: Record<string, 0 | 90 | 180 | 270 | undefined>;
  rejectLabel: string;
}

const iconButton =
  "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

export default function FileList({
  files,
  onRemove,
  onMove,
  onReorder,
  thumbs,
  imageThumbs,
  onRotate,
  rotations,
  rejectLabel,
}: Props) {
  const t = useTranslations("ToolUi");
  const [dragged, setDragged] = useState<number | null>(null);
  const tc = useTranslations("Converter");
  const locale = useLocale() as Locale;

  return (
    <ol className="flex flex-col gap-2 py-3">
      {files.map((item, i) => {
        const Icon =
          item.format && formats[item.format].category === "image"
            ? FileImage
            : FileText;
        return (
          <li
            key={item.id}
            {...(onReorder && {
              draggable: true,
              onDragStart: (e: DragEvent) => {
                // Firefox only starts a drag when data is set.
                e.dataTransfer.setData("text/plain", String(i));
                e.dataTransfer.effectAllowed = "move";
                setDragged(i);
              },
              onDragEnd: () => setDragged(null),
              onDragOver: (e: DragEvent) => e.preventDefault(),
              onDrop: (e: DragEvent) => {
                e.preventDefault();
                if (dragged !== null) onReorder(dragged, i);
                setDragged(null);
              },
            })}
            className={`flex items-center gap-2 rounded-xl border p-2.5 ${
              item.format === null
                ? "border-danger/30 bg-danger-soft/60"
                : dragged === i
                  ? "border-brand bg-surface opacity-50"
                  : "border-border bg-surface"
            }${onReorder ? " cursor-grab" : ""}`}
          >
            {onMove && (
              <span className="w-5 text-right text-sm text-muted tabular-nums">
                {i + 1}
              </span>
            )}
            {thumbs && item.format ? (
              <FileThumb url={thumbs[item.id]} name={item.file.name} image={imageThumbs} rotation={rotations?.[item.id]} />
            ) : (
              <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted sm:grid">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium" title={item.file.name}>
                {item.file.name}
              </span>
              <span className="flex items-center gap-1.5 text-sm whitespace-nowrap text-muted">
                <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-bold text-brand">
                  {item.format
                    ? formats[item.format].label
                    : item.format === null
                      ? "?"
                      : "…"}
                </span>
                {item.format === null ? (
                  <span className="inline-flex items-center gap-1 text-danger">
                    <AlertCircle aria-hidden="true" className="h-4 w-4" />
                    {item.file.size === 0 ? t("emptyFile") : rejectLabel}
                  </span>
                ) : (
                  <span className="tabular-nums">
                    {formatBytes(item.file.size, locale)}
                  </span>
                )}
              </span>
            </span>
            {onRotate && item.format && (
              <button
                type="button"
                className={iconButton}
                onClick={() => onRotate(item.id)}
                aria-label={t("rotateImage", { name: item.file.name })}
              >
                <RotateCw aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
            {onMove && (
              <>
                <button
                  type="button"
                  className={iconButton}
                  disabled={i === 0}
                  onClick={() => onMove(item.id, -1)}
                  aria-label={t("moveUp", { name: item.file.name })}
                >
                  <ChevronUp aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  disabled={i === files.length - 1}
                  onClick={() => onMove(item.id, 1)}
                  aria-label={t("moveDown", { name: item.file.name })}
                >
                  <ChevronDown aria-hidden="true" className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              className={iconButton}
              onClick={() => onRemove(item.id)}
              aria-label={tc("remove", { name: item.file.name })}
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
