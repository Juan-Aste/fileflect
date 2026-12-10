"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

/** Past this many pictures the preview stops (the download has everything). */
export const GALLERY_LIMIT = 48;

export interface GalleryItem {
  blob: Blob;
  alt: string;
}

/** A grid of small pictures of what a result contains, drawn from local blobs. */
export default function OutputGallery({ items, total = items.length }: { items: GalleryItem[]; total?: number }) {
  const t = useTranslations("ToolUi");
  const shown = items.slice(0, GALLERY_LIMIT);
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    const created = items.slice(0, GALLERY_LIMIT).map((item) => URL.createObjectURL(item.blob));
    setUrls(created);
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [items]);

  if (shown.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label={t("preview")} className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        {shown.map((item, i) => (
          <li key={i} className="grid aspect-[4/3] place-items-center overflow-hidden rounded-lg border border-border bg-surface-2">
            {urls[i] && (
              // eslint-disable-next-line @next/next/no-img-element -- local object URL
              <img src={urls[i]} alt={item.alt} draggable={false} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
            )}
          </li>
        ))}
      </ul>
      {total > shown.length && <p className="text-sm text-muted">{t("galleryMore", { shown: shown.length, total })}</p>}
    </div>
  );
}
