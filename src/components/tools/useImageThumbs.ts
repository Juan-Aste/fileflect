"use client";

import { useEffect, useRef, useState } from "react";
import { serialQueue } from "@/lib/concurrency";
import type { ToolFile } from "./useToolFiles";

/** Thumbnails are decoded one at a time: a full photo can take ~100 MB while decoding. */
const enqueue = serialQueue();
const SIDE = 112;

async function nativeThumb(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D context");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))), "image/jpeg", 0.8),
    );
  } finally {
    bitmap.close();
  }
}

async function makeThumb(item: ToolFile): Promise<Blob> {
  try {
    return await nativeThumb(item.file);
  } catch (nativeError) {
    // HEIC, TIFF and the like: the image codecs (loaded only now, for this file).
    if (!item.format) throw nativeError;
    const { convertImage } = await import("@/lib/image/client");
    return (await convertImage(item.file, item.format, "jpg", { quality: 80, resize: { mode: "fit", width: SIDE, height: SIDE } })).blob;
  }
}

/**
 * Small preview URLs for picked image files, by file id: undefined while
 * decoding, null when the image can't be shown. Nothing is decoded until a file is added.
 */
export function useImageThumbs(files: readonly ToolFile[]) {
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const started = useRef(new Set<string>());
  const urls = useRef(new Map<string, string>());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const live = urls.current;
    const begun = started.current;
    return () => {
      alive.current = false;
      live.forEach((u) => URL.revokeObjectURL(u));
      live.clear();
      begun.clear();
    };
  }, []);

  useEffect(() => {
    const ids = new Set(files.map((f) => f.id));
    for (const id of [...started.current]) {
      if (ids.has(id)) continue;
      const url = urls.current.get(id);
      if (url) URL.revokeObjectURL(url);
      urls.current.delete(id);
      started.current.delete(id);
      setThumbs((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== id)));
    }
    for (const item of files) {
      if (!item.format || started.current.has(item.id)) continue;
      started.current.add(item.id);
      enqueue(() => (started.current.has(item.id) ? makeThumb(item) : Promise.reject(new Error("removed"))))
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          // Removed (or unmounted) while decoding.
          if (!alive.current || !started.current.has(item.id)) return URL.revokeObjectURL(url);
          const previous = urls.current.get(item.id);
          if (previous) URL.revokeObjectURL(previous);
          urls.current.set(item.id, url);
          setThumbs((prev) => ({ ...prev, [item.id]: url }));
        })
        .catch(() => {
          if (alive.current && started.current.has(item.id)) setThumbs((prev) => ({ ...prev, [item.id]: null }));
        });
    }
  }, [files]);

  return thumbs;
}
