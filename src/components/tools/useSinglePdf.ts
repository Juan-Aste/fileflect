"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { inspectPdfFile, unlockPdfFile, type PdfFacts } from "@/lib/pdf/client";
import { pdfNeedsPassword } from "@/lib/pdf/render";
import { useToolFiles } from "./useToolFiles";

const ACCEPTED = ["pdf"] as const;

export type PdfInspection = { status: "ready"; pages: number } | { status: "locked" } | { status: "broken" };

/**
 * Reads the page count; an encrypted PDF is checked with pdf.js (already used
 * by these tools for previews) to tell an open password from permissions
 * only. qpdf is not loaded here: only when the password is confirmed.
 */
export async function inspectSinglePdf(
  file: Blob,
  inspect: (file: Blob) => Promise<PdfFacts> = inspectPdfFile,
  needsPassword: (file: Blob) => Promise<boolean> = pdfNeedsPassword,
): Promise<PdfInspection> {
  let info: PdfFacts;
  try {
    info = await inspect(file);
  } catch {
    return { status: "broken" };
  }
  // Only an encrypted file is opened with pdf.js; an unreadable one that is
  // encrypted (pdf-lib fails on encrypted object streams) may just be locked.
  if (info.encrypted && (await needsPassword(file))) return { status: "locked" };
  return info.pages === null ? { status: "broken" } : { status: "ready", pages: info.pages };
}

/** The decrypted copy of a PDF, with the same name (the password is not kept anywhere). */
export async function unlockedPdf(
  file: File,
  password: string,
  unlock: (file: Blob, password: string) => Promise<Blob> = unlockPdfFile,
): Promise<File> {
  const blob = await unlock(file, password);
  return new File([blob], file.name, { type: "application/pdf", lastModified: file.lastModified });
}

/**
 * One PDF input (a new pick replaces it) plus its page count. A PDF with an
 * open password is `locked`: `file` stays null (the tool shows nothing yet)
 * until `unlock(password)` swaps it for the decrypted copy, in memory.
 */
export function useSinglePdf() {
  const { files, ready, detecting, add, remove, clear, replace } = useToolFiles(ACCEPTED);
  const [inspection, setInspection] = useState<PdfInspection | null>(null);
  const picked = ready[0] ?? null;
  const raw = picked?.file ?? null;
  const current = useRef(raw);
  current.current = raw;

  const pick = useCallback(
    (list: File[]) => {
      clear();
      add(list.slice(0, 1));
    },
    [add, clear],
  );

  useEffect(() => {
    setInspection(null);
    if (!raw) return;
    let cancelled = false;
    inspectSinglePdf(raw).then((result) => !cancelled && setInspection(result));
    return () => {
      cancelled = true;
    };
  }, [raw]);

  /** Rejects with the error (e.g. `pdfWrongPassword`) for the form to show. */
  const unlock = useCallback(
    async (password: string) => {
      if (!picked) return;
      const opened = await unlockedPdf(picked.file, password);
      // A new pick while qpdf was working wins.
      if (current.current === picked.file) replace(picked.id, opened);
    },
    [picked, replace],
  );

  const locked = inspection?.status === "locked";
  const broken = inspection?.status === "broken";
  const file = inspection && !locked ? raw : null;
  const pages = inspection?.status === "ready" ? inspection.pages : null;

  return { files, file, pages, broken, locked, detecting, pick, remove, clear, unlock };
}
