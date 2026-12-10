"use client";

// The optional "Trim" section of the video tools (phase 20.4h): the same start/end
// picker as "Trim video", used inside Compress, Convert, Speed and Extract audio so a
// part of a video can be processed without downloading and uploading it again.
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { TrimRange } from "@/lib/audio/time";
import ChoiceGroup from "../ChoiceGroup";
import { AudioSection } from "../audio/AudioSections";
import VideoRangePicker, { type VideoSelection } from "./VideoRangePicker";

type CutMode = "exact" | "fast";

export interface VideoTrim {
  /** The section is open: the trim applies. */
  open: boolean;
  /** The selected part, only with the section open and a single valid file. */
  range: TrimRange | null;
  /** Cut at the exact frame (re-encodes); false copies from the key frame before the start. */
  exact: boolean;
  /** False while the section is open but there is no valid single file and range. */
  ready: boolean;
  /** Pass the shell's `onFilesChange` here. */
  setFiles: (files: File[]) => void;
  section: ReactNode;
}

/** State and UI of the trim section. With `modes`, the user also picks the exact or the fast cut. */
export function useVideoTrim({ modes = false }: { modes?: boolean } = {}): VideoTrim {
  const t = useTranslations("VideoTool");
  const ta = useTranslations("AudioTool");
  const tv = useTranslations("TrimVideoTool");
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [selection, setSelection] = useState<VideoSelection>({ range: null, duration: null });
  const [mode, setMode] = useState<CutMode>("exact");
  const single = files.length === 1 ? files[0]! : null;
  const range = open && single ? selection.range : null;

  const section = (
    <AudioSection title={ta("sections.trim")} open={open} onToggle={() => setOpen((o) => !o)}>
      {single ? (
        <>
          <VideoRangePicker file={single} onChange={setSelection} />
          {modes && selection.duration !== null && (
            <>
              <ChoiceGroup legend={tv("mode")} value={mode} onChange={setMode} options={(["exact", "fast"] as const).map((m) => ({ value: m, label: tv(`modes.${m}`) }))} />
              <p className="text-sm text-muted">{tv(mode === "exact" ? "exactNote" : "fastNote")}</p>
            </>
          )}
        </>
      ) : (
        <p className="text-sm text-muted">{t("trimOneFile")}</p>
      )}
    </AudioSection>
  );

  return { open, range, exact: !modes || mode === "exact", ready: !open || range !== null, setFiles, section };
}
