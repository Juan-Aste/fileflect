"use client";

import { useEffect, useRef, useState } from "react";
import type { ToolFile } from "./useToolFiles";

/**
 * A thumbnail URL of the first page of each accepted PDF in a file list, by
 * file id: undefined while rendering, null when it could not be rendered
 * (e.g. a PDF with an open password). One file at a time; pdf.js loads only
 * once there is a file.
 */
export function usePdfFirstPages(files: readonly ToolFile[]) {
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  // Ids already queued, with their URL once rendered (to revoke it). Each
  // entry is its own object, so a render queued for a dropped entry is ignored.
  const known = useRef(new Map<string, { url: string | null }>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const map = known.current;
    return () => {
      alive.current = false;
      map.forEach(({ url }) => url && URL.revokeObjectURL(url));
      map.clear();
    };
  }, []);

  useEffect(() => {
    const ids = new Set(files.map((f) => f.id));
    let dropped = false;
    for (const [id, entry] of known.current) {
      if (ids.has(id)) continue;
      if (entry.url) URL.revokeObjectURL(entry.url);
      known.current.delete(id);
      dropped = true;
    }
    if (dropped) setThumbs((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => ids.has(id))));
    for (const item of files) {
      if (!item.format || known.current.has(item.id)) continue;
      const entry = { url: null as string | null };
      known.current.set(item.id, entry);
      const current = () => alive.current && known.current.get(item.id) === entry;
      queue.current = queue.current.then(async () => {
        let url: string | null = null;
        try {
          if (!current()) return;
          const { openPdf, pageThumbnail } = await import("@/lib/pdf/render");
          const doc = await openPdf(item.file);
          try {
            url = await pageThumbnail(doc, 0, 96);
          } finally {
            await doc.loadingTask.destroy();
          }
        } catch (error) {
          console.error(error);
        }
        if (!current()) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        entry.url = url;
        setThumbs((prev) => ({ ...prev, [item.id]: url }));
      });
    }
  }, [files]);

  return thumbs;
}
