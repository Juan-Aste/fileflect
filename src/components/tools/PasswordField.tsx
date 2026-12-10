"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import { field } from "@/components/ui/styles";
import { MAX_PASSWORD_LENGTH } from "@/lib/pdf/password-options";

/** Password input; `visible` comes from a shared ShowToggle. */
export default function PasswordField({
  label,
  value,
  onChange,
  visible,
  invalid,
  autoComplete,
  describedBy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  invalid?: boolean;
  autoComplete: string;
  describedBy?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_PASSWORD_LENGTH}
        autoComplete={autoComplete}
        spellCheck={false}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={`h-10 ${field}`}
      />
    </div>
  );
}

export function ShowToggle({ visible, onChange }: { visible: boolean; onChange: (v: boolean) => void }) {
  const t = useTranslations("PdfTools");
  return (
    <button
      type="button"
      onClick={() => onChange(!visible)}
      aria-pressed={visible}
      className="inline-flex w-fit items-center gap-1.5 rounded text-sm text-brand underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {visible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
      {t("showPassword")}
    </button>
  );
}
