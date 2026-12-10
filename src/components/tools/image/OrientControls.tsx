"use client";

import { useTranslations } from "next-intl";
import type { Orientation, OrientStep } from "@/lib/image/orient";

/** Small secondary button (turn and flip). */
const orientButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-semibold transition duration-150 hover:border-brand hover:text-brand active:translate-y-px";

export const turnName = { 0: "none", 90: "right", 180: "half", 270: "left" } as const;

/**
 * Turn 90° and flip buttons with a spoken state line. The flip buttons carry no `aria-pressed`
 * on purpose: after a turn "horizontal" is ambiguous, so the state is announced in words.
 */
export default function OrientControls({ orientation, onStep }: { orientation: Orientation; onStep: (step: OrientStep) => void }) {
  const t = useTranslations("ImageTools");
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{t("cropOrientation")}</legend>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["left", "↺", t("cropRotateLeft")],
            ["right", "↻", t("cropRotateRight")],
            ["flipH", "⇆", t("flipH")],
            ["flipV", "⇅", t("flipV")],
          ] as const
        ).map(([step, icon, label]) => (
          <button key={step} type="button" onClick={() => onStep(step)} className={orientButton}>
            <span aria-hidden="true">{icon}</span>
            {label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted" aria-live="polite">
        {t("cropOrientationState", { turn: turnName[orientation.rotate], mirrored: orientation.flipH ? "yes" : "no" })}
      </p>
    </fieldset>
  );
}
