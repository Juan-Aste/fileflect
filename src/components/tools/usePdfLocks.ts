"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type PdfLock = "checking" | "locked" | "ok";

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/**
 * Which of several picked PDFs have an open password (the tool asks for it
 * on the same screen). Each file is inspected once; the PDF code is loaded
 * only when there is a PDF to look at. A damaged file counts as `ok`: the
 * tool reports it when it runs, as before.
 */
export function usePdfLocks<K extends string | number>(items: readonly { id: K; file: File }[], enabled = true): Map<K, PdfLock> {
  const results = useRef(new WeakMap<File, "locked" | "ok">());
  const pending = useRef(new WeakSet<File>());
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    for (const { file } of items) {
      if (!isPdf(file) || results.current.has(file) || pending.current.has(file)) continue;
      pending.current.add(file);
      import("./useSinglePdf")
        .then(({ inspectSinglePdf }) => inspectSinglePdf(file))
        .then((inspection) => results.current.set(file, inspection.status === "locked" ? "locked" : "ok"))
        .catch(() => results.current.set(file, "ok"))
        .finally(() => setVersion((v) => v + 1));
    }
  }, [items, enabled]);

  return useMemo(() => {
    const map = new Map<K, PdfLock>();
    for (const { id, file } of items) {
      map.set(id, !enabled || !isPdf(file) ? "ok" : (results.current.get(file) ?? "checking"));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` marks a finished inspection
  }, [items, enabled, version]);
}

/** The decrypted copy of a locked PDF (qpdf loads only now), with the same name. */
export async function openLockedPdf(file: File, password: string): Promise<File> {
  const { unlockedPdf } = await import("./useSinglePdf");
  return unlockedPdf(file, password);
}
