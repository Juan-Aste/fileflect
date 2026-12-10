"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { LockKeyhole } from "lucide-react";
import { buttonPrimarySmall } from "@/components/ui/styles";
import { errorCode } from "@/lib/convert-error";
import type { ApiErrorCode } from "@/lib/api-errors";
import PasswordField, { ShowToggle } from "./PasswordField";
import ToolAlert from "./ToolAlert";

/**
 * Asks for the open password of a PDF inside the tool (`name` tells which file when there are several). The password lives only
 * in this form's state (gone once the PDF opens) and goes to the PDF worker.
 */
export default function PdfUnlockForm({ onUnlock, name }: { onUnlock: (password: string) => Promise<void>; name?: string }) {
  const t = useTranslations("ToolUi");
  const tp = useTranslations("PdfTools");
  const te = useTranslations("ApiErrors");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const noteId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || working) return;
    setWorking(true);
    setError(null);
    try {
      await onUnlock(password);
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <form onSubmit={submit} className="mb-3 flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-3 sm:p-4">
      <p id={noteId} className="flex items-start gap-2 text-sm">
        <LockKeyhole aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <span>
          {name && <strong className="block break-all">{name}</strong>}
          {t("lockedPdf")}
        </span>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="sm:min-w-0 sm:flex-1">
          <PasswordField
            label={tp("currentPassword")}
            value={password}
            onChange={(value) => {
              setPassword(value);
              setError(null);
            }}
            visible={visible}
            invalid={error === "pdfWrongPassword"}
            autoComplete="off"
            describedBy={noteId}
          />
        </div>
        <button type="submit" className={`${buttonPrimarySmall} h-10 sm:px-4`} disabled={!password || working} aria-busy={working || undefined}>
          {working ? t("openingLocked") : t("openLocked")}
        </button>
      </div>
      <ShowToggle visible={visible} onChange={setVisible} />
      {error && <ToolAlert>{te(error)}</ToolAlert>}
    </form>
  );
}
