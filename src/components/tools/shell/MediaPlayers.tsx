"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

export interface MediaItem {
  /** Object URL of the file. */
  url: string;
  kind: "audio" | "video";
  /** Shown above the player ("Original", "Result" or the file name). */
  label: string;
}

/** Plays the file in a native player; if the browser can't decode the format, says so (the download still works). */
function Player({ item }: { item: MediaItem }) {
  const t = useTranslations("ToolUi");
  const [failed, setFailed] = useState(false);
  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      <figcaption className="truncate text-sm font-semibold" title={item.label}>
        {item.label}
      </figcaption>
      {failed ? (
        <p role="status" className="rounded-lg border border-border p-3 text-sm text-muted">
          {t("mediaNoPlay")}
        </p>
      ) : item.kind === "video" ? (
        <video src={item.url} controls preload="metadata" playsInline aria-label={item.label} onError={() => setFailed(true)} className="max-h-72 w-full rounded-lg border border-border bg-black" />
      ) : (
        <audio src={item.url} controls preload="metadata" aria-label={item.label} onError={() => setFailed(true)} className="w-full" />
      )}
    </figure>
  );
}

/** The original and the results of an audio or video tool, one player each, before the download. */
export default function MediaPlayers({ items }: { items: MediaItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((item, i) => (
        <Player key={`${i}-${item.url}`} item={item} />
      ))}
    </div>
  );
}
