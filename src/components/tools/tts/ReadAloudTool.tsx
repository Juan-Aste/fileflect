"use client";

import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Download,
  Eraser,
  FileUp,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from "lucide-react";
import {
  buttonPrimary,
  buttonSecondary,
  card,
  field,
} from "@/components/ui/styles";
import { tools } from "@/config/tools";
import type { FormatId } from "@/config/formats";
import { errorCode } from "@/lib/convert-error";
import { saveBlob } from "@/lib/download";
import { reportConversion } from "@/lib/stats-client";
import type { TextSourceKind } from "@/lib/tts/extract";
import {
  detectLanguage,
  splitSentences,
  ttsLanguages,
  TTS_MAX_CHARS,
  type TtsLanguage,
} from "@/lib/tts/text";
import {
  clampRate,
  defaultVoice,
  SPEECH_RATES,
  speechLang,
  voicesFor,
} from "@/lib/tts/voices";
import ProgressBar from "../ProgressBar";
import ToolAlert from "../ToolAlert";
import { useCloudSpeech } from "./useCloudSpeech";
import {
  cloudRecommended,
  cloudSamplePath,
  cloudVoices,
  cloudVoicesFor,
} from "@/lib/tts/cloud-voices";
import type { CloudStatus } from "@/lib/tts/cloud-client";
import { useDeviceSpeech, useSpeechVoices } from "./useDeviceSpeech";

const RATE_KEY = "fileflect.tts.rate";
const ENGINE_KEY = "fileflect.tts.engine";
const cloudVoiceKey = (language: TtsLanguage) =>
  `fileflect.tts.cloudVoice.${language}`;
type Engine = "device" | "cloud";
const engines = ["device", "cloud"] as const;
const voiceKey = (language: TtsLanguage) => `fileflect.tts.voice.${language}`;

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the choice just isn't remembered.
  }
}

const sourceFormat: Record<TextSourceKind, FormatId> = {
  txt: "txt",
  md: "md",
  html: "html",
  docx: "docx",
  epub: "epub",
  pdf: "pdf",
  image: "png",
};

/** Pastes, types or opens a text and reads it aloud with the device's voices. */
export default function ReadAloudTool() {
  const t = useTranslations("ReadAloudTool");
  const te = useTranslations("ApiErrors");
  const locale = useLocale();
  const pageLanguage = (ttsLanguages as readonly string[]).includes(locale)
    ? (locale as TtsLanguage)
    : "en";
  const textId = useId();
  const hintId = useId();
  const languageId = useId();
  const voiceId = useId();
  const rateId = useId();
  const engineId = useId();
  const fileInput = useRef<HTMLInputElement>(null);

  const [text, setText] = useState("");
  const [source, setSource] = useState<FormatId>("txt");
  const [language, setLanguage] = useState<TtsLanguage>(pageLanguage);
  const [languageChosen, setLanguageChosen] = useState(false);
  const [loading, setLoading] = useState<{
    progress: number;
    controller: AbortController;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [rate, setRate] = useState(1);
  const [voiceURI, setVoiceURI] = useState<string | null>(null);
  const [title, setTitle] = useState<string | undefined>(undefined);
  const [engine, setEngine] = useState<Engine>("device");
  // Cloud voice (/api/tts): null until the server answers; off without GOOGLE_TTS_API_KEY.
  const [cloud, setCloud] = useState<CloudStatus | null>(null);
  const [cloudVoicePicked, setCloudVoice] = useState<string | null>(null);
  const [mp3, setMp3] = useState<{
    done: number;
    total: number;
    controller: AbortController;
  } | null>(null);
  const [mp3Notice, setMp3Notice] = useState<string | null>(null);
  const [mp3Error, setMp3Error] = useState<string | null>(null);
  const reported = useRef(false);

  useEffect(() => {
    setRate(clampRate(readStored(RATE_KEY) ?? 1));
    const storedEngine = readStored(ENGINE_KEY);
    if (storedEngine === "cloud") setEngine(storedEngine);
    // A small JSON request once the page has loaded and is idle: whether the cloud voice is on.
    let live = true;
    let timer = 0;
    const ask = () => {
      timer = window.setTimeout(() => {
        void import("@/lib/tts/cloud-client")
          .then(({ cloudStatus }) => cloudStatus())
          .then((status) => live && setCloud(status));
      }, 0);
    };
    const idle = () =>
      window.requestIdleCallback
        ? window.requestIdleCallback(ask, { timeout: 2000 })
        : ask();
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
    return () => {
      live = false;
      window.removeEventListener("load", idle);
      window.clearTimeout(timer);
    };
  }, []);

  const deferredText = useDeferredValue(text);
  const sentences = useMemo(() => splitSentences(deferredText), [deferredText]);
  const detected = useMemo(
    () => detectLanguage(deferredText, pageLanguage),
    [deferredText, pageLanguage],
  );
  useEffect(() => {
    if (!languageChosen) setLanguage(detected);
  }, [detected, languageChosen]);

  const device = useSpeechVoices();
  const voices = useMemo(
    () => voicesFor(device.voices, language),
    [device.voices, language],
  );
  useEffect(
    () =>
      setVoiceURI(
        defaultVoice(voices, readStored(voiceKey(language)))?.voiceURI ?? null,
      ),
    [voices, language],
  );
  const voice = voices.find((v) => v.voiceURI === voiceURI);

  const cloudListed = cloud?.enabled === true;
  // Configured and under the site's monthly cap.
  const cloudOn = cloudListed && cloud?.available !== false;
  const cloudChoices = useMemo(() => cloudVoicesFor(language), [language]);
  useEffect(() => {
    const stored = readStored(cloudVoiceKey(language));
    setCloudVoice(
      cloudVoices[language].some((v) => v.id === stored) ? stored : null,
    );
  }, [language]);
  const cloudVoiceId =
    cloudChoices.find((v) => v.id === cloudVoicePicked)?.id ??
    cloudChoices[0]!.id;
  // The engine asked for, when it can be used; without device voices, the cloud one if it is on.
  const wanted: Engine = engine === "cloud" && !cloudOn ? "device" : engine;
  const active: Engine =
    wanted === "device" && device.supported === false && cloudOn
      ? "cloud"
      : wanted;
  const useCloud = active === "cloud";
  const deviceSpeech = useDeviceSpeech({
    sentences,
    voice,
    lang: speechLang[language],
    rate,
  });
  const cloudSpeech = useCloudSpeech({ sentences, voice: cloudVoiceId, rate });
  const speech = useCloud ? cloudSpeech : deviceSpeech;
  // The MP3 needs the cloud voice; without it the button is not shown.
  const busy = mp3 !== null;
  const reading = speech.status !== "idle";

  // Switching the kind of voice stops the reading of the others.
  useEffect(() => {
    if (active !== "device") deviceSpeech.stop();
    if (active !== "cloud") cloudSpeech.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // The monthly cap was reached while reading: the cloud option turns off.
  useEffect(() => {
    if (cloudSpeech.errorCode === "ttsMonthlyLimit")
      setCloud((c) => (c ? { ...c, available: false } : c));
  }, [cloudSpeech.errorCode]);

  async function open(file: File | undefined) {
    if (!file) return;
    loading?.controller.abort();
    setLoadError(null);
    setNotice(null);
    if (file.size === 0) return setLoadError(te("fileDamaged"));
    if (file.size > (tools["text-to-speech"].limits.maxFileBytes ?? Infinity))
      return setLoadError(te("fileTooLarge"));
    const controller = new AbortController();
    setLoading({ progress: 0, controller });
    try {
      const { extractTextFromFile } = await import("@/lib/tts/extract");
      const result = await extractTextFromFile(file, {
        ocrLanguage: language,
        signal: controller.signal,
        onProgress: (progress) =>
          setLoading((l) =>
            l?.controller === controller ? { ...l, progress } : l,
          ),
      });
      if (controller.signal.aborted) return;
      if (!result.text) return setLoadError(t("noTextInFile"));
      const cut = result.text.length > TTS_MAX_CHARS;
      setText(result.text.slice(0, TTS_MAX_CHARS));
      setSource(sourceFormat[result.kind]);
      setTitle(result.title ?? file.name.replace(/\.[^.]+$/, ""));
      setLanguageChosen(false);
      reported.current = false;
      setNotice(
        cut
          ? t("truncated", {
              count: result.text.length.toLocaleString(locale),
              max: TTS_MAX_CHARS.toLocaleString(locale),
            })
          : t("loadedFrom", { name: file.name }),
      );
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(te(errorCode(error)));
    } finally {
      setLoading((l) => (l?.controller === controller ? null : l));
    }
  }

  /** MP3 with the cloud voice: sentences fetched three at a time, decoded and encoded again in order. */
  async function downloadMp3() {
    if (sentences.length === 0) return;
    speech.stop();
    setMp3Error(null);
    setMp3Notice(null);
    const controller = new AbortController();
    const list = sentences;
    const voiceId = cloudVoiceId;
    setMp3({ done: 0, total: list.length, controller });
    try {
      const [
        { speakCloudSentence, inOrder },
        { createMp3Writer, mp3FileName },
      ] = await Promise.all([
        import("@/lib/tts/cloud-client"),
        import("@/lib/tts/mp3"),
      ]);
      let writer: Awaited<ReturnType<typeof createMp3Writer>> | null = null;
      await inOrder(
        list.length,
        3,
        (i) =>
          speakCloudSentence(
            list[i]!.text,
            { voice: voiceId, rate },
            controller.signal,
          ),
        async (audio, i) => {
          if (controller.signal.aborted)
            throw new DOMException("Aborted", "AbortError");
          writer ??= await createMp3Writer(audio.sampleRate);
          if (audio.pcm.length) await writer.add(audio.pcm);
          setMp3((m) =>
            m?.controller === controller ? { ...m, done: i + 1 } : m,
          );
        },
      );
      if (!writer) return;
      const data = await (
        writer as Awaited<ReturnType<typeof createMp3Writer>>
      ).finish();
      const name = mp3FileName(text, title);
      saveBlob(
        new Blob([data as Uint8Array<ArrayBuffer>], { type: "audio/mpeg" }),
        name,
      );
      setMp3Notice(t("mp3Done", { name }));
      reportConversion({
        tool: "text-to-speech",
        from: source,
        to: "mp3",
        size: new Blob([text]).size,
        success: true,
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = errorCode(error);
      if (code === "ttsMonthlyLimit")
        setCloud((c) => (c ? { ...c, available: false } : c));
      setMp3Error(te(code));
    } finally {
      setMp3((m) => (m?.controller === controller ? null : m));
    }
  }

  function startPlaying() {
    speech.play();
  }

  function play() {
    if (sentences.length === 0 || busy) return;
    if (useCloud) cloudSpeech.unlock();
    startPlaying();
    if (!reported.current) {
      reported.current = true;
      reportConversion({
        tool: "text-to-speech",
        from: source,
        to: "txt",
        size: new Blob([text]).size,
        success: true,
      });
    }
  }

  const toggle = () =>
    speech.status === "playing"
      ? speech.pause()
      : speech.status === "paused"
        ? speech.resume()
        : play();
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;

  // Space bar pauses and resumes, except while typing or on a control that uses it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.key !== " ") return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "textarea, input, select, button, a, [contenteditable='true'], [role='slider']",
        )
      )
        return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      toggleRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const languageName = (l: TtsLanguage) => t(`languages.${l}`);
  const number = (n: number) => n.toLocaleString(locale);
  const statusText =
    speech.status === "playing"
      ? t("statusPlaying")
      : speech.status === "paused"
        ? t("statusPaused")
        : speech.finished
          ? t("statusFinished")
          : "";
  const noSupport = device.supported === false && active === "device";
  const noVoices = device.supported && device.ready && voices.length === 0;

  return (
    <div className={`${card} flex flex-col gap-4 p-4 sm:p-6`}>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={textId} className="text-sm font-medium">
            {t("textLabel")}
          </label>
          <div className="flex items-center gap-1">
            {text && !reading && (
              <button
                type="button"
                onClick={() => {
                  setText("");
                  setNotice(null);
                  setLanguageChosen(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted hover:bg-brand-soft hover:text-brand"
              >
                <Eraser aria-hidden="true" className="h-4 w-4" />
                {t("clear")}
              </button>
            )}
            <button
              type="button"
              disabled={reading}
              onClick={() => fileInput.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-50"
            >
              <FileUp aria-hidden="true" className="h-4 w-4" />
              {t("openFile")}
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            data-testid="tts-file"
            accept=".txt,.md,.markdown,.html,.htm,.docx,.epub,.pdf,image/*,.heic,.heif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void open(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <p id={hintId} className="text-xs text-muted">
          {t("fileHint")}
        </p>
        {reading ? (
          <ReadingView
            text={text}
            sentence={sentences[speech.index]}
            word={speech.word}
            label={t("readingView")}
          />
        ) : (
          <div
            className="relative"
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("Files")) return;
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              if (!e.dataTransfer.files.length) return;
              e.preventDefault();
              setDragging(false);
              void open(e.dataTransfer.files[0]);
            }}
          >
            <textarea
              id={textId}
              value={text}
              maxLength={TTS_MAX_CHARS}
              aria-describedby={hintId}
              placeholder={t("placeholder")}
              onChange={(e) => {
                setText(e.target.value);
                setNotice(null);
              }}
              rows={10}
              className={`h-72 w-full resize-y py-2 ${field}`}
            />
            {dragging && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl border-2 border-dashed border-brand bg-brand-soft/90 font-semibold text-brand">
                {t("dropHere")}
              </div>
            )}
          </div>
        )}
        <p
          className={`text-xs tabular-nums ${text.length >= TTS_MAX_CHARS ? "text-danger" : "text-muted"}`}
        >
          {text.length >= TTS_MAX_CHARS
            ? t("limitReached", { max: number(TTS_MAX_CHARS) })
            : t("count", {
                count: number(text.length),
                max: number(TTS_MAX_CHARS),
              })}
        </p>
        {notice && <p className="text-sm text-muted">{notice}</p>}
      </div>

      {loading && (
        <div className="flex flex-col gap-2">
          <ProgressBar value={loading.progress} label={t("extracting")} />
          <button
            type="button"
            onClick={() => loading.controller.abort()}
            className={`self-start ${buttonSecondary}`}
          >
            {t("cancel")}
          </button>
        </div>
      )}
      {loadError && <ToolAlert>{loadError}</ToolAlert>}

      {cloudListed && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("engine")}</legend>
          <div className="flex flex-wrap gap-2" role="presentation">
            {engines.map((kind) => {
              const disabled =
                reading ||
                busy ||
                (kind === "cloud" && !cloudOn) ||
                (kind === "device" && device.supported === false);
              const checked = kind === active;
              return (
                <label
                  key={kind}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${checked ? "border-brand bg-brand-soft text-brand" : "border-border-strong bg-surface"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                >
                  <input
                    type="radio"
                    name={engineId}
                    value={kind}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => {
                      setEngine(kind);
                      store(ENGINE_KEY, kind);
                    }}
                    className="accent-brand-solid"
                  />
                  {kind === "cloud" ? t("engineCloud") : t("engineDevice")}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted" data-testid="tts-cloud-notice">
            {cloudOn ? t("cloudNotice") : t("cloudUnavailable")}
          </p>
        </fieldset>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor={languageId}>{t("language")}</label>
          <select
            id={languageId}
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value as TtsLanguage);
              setLanguageChosen(true);
            }}
            className={`h-10 ${field}`}
          >
            {ttsLanguages.map((l) => (
              <option key={l} value={l}>
                {languageName(l)}
              </option>
            ))}
          </select>
          {text.trim() && (
            <span className="text-xs font-normal text-muted">
              {t("detected", { language: languageName(detected) })}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor={voiceId}>{t("voice")}</label>
          {useCloud ? (
            <select
              id={voiceId}
              value={cloudVoiceId}
              onChange={(e) => {
                setCloudVoice(e.target.value);
                store(cloudVoiceKey(language), e.target.value);
              }}
              className={`h-10 ${field}`}
            >
              {cloudChoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {cloudVoiceName(v, cloudVoices[language], locale, t)}
                  {cloudRecommended(language) === v.id
                    ? ` · ${t("aiRecommended")}`
                    : ""}
                </option>
              ))}
            </select>
          ) : (
            <select
              id={voiceId}
              value={voiceURI ?? ""}
              disabled={voices.length === 0}
              onChange={(e) => {
                setVoiceURI(e.target.value);
                store(voiceKey(language), e.target.value);
              }}
              className={`h-10 ${field}`}
            >
              {voices.length === 0 && (
                <option value="">{t("defaultVoice")}</option>
              )}
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.localService ? v.name : t("voiceOnline", { name: v.name })}
                </option>
              ))}
            </select>
          )}
          {useCloud && cloudSamplePath(cloudVoiceId) && (
            <CloudSample
              src={cloudSamplePath(cloudVoiceId)!}
              label={t("aiSamplePlay", {
                voice: cloudVoiceName(
                  cloudChoices.find((v) => v.id === cloudVoiceId)!,
                  cloudVoices[language],
                  locale,
                  t,
                ),
              })}
            />
          )}
        </div>
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor={rateId}>{t("speed")}</label>
          <select
            id={rateId}
            value={rate}
            onChange={(e) => {
              const value = clampRate(e.target.value);
              setRate(value);
              store(RATE_KEY, String(value));
            }}
            className={`h-10 ${field}`}
          >
            {SPEECH_RATES.map((r) => (
              <option key={r} value={r}>
                {`${r.toLocaleString(locale)}×`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {noSupport && <ToolAlert>{t("noSupport")}</ToolAlert>}
      {!noSupport && noVoices && (
        <p className="text-sm text-muted">
          {t("noVoices", { language: languageName(language) })}
        </p>
      )}
      {speech.failed && (
        <ToolAlert>
          {useCloud
            ? te(cloudSpeech.errorCode ?? "serviceUnavailable")
            : t("speechError")}
        </ToolAlert>
      )}
      {voices.some((v) => !v.localService) && (
        <p className="text-xs text-muted">{t("onlineNote")}</p>
      )}

      {mp3Error && <ToolAlert>{mp3Error}</ToolAlert>}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            disabled={noSupport || sentences.length === 0 || busy}
            className={buttonPrimary}
          >
            {speech.status === "playing" ? (
              <Pause aria-hidden="true" className="h-5 w-5" />
            ) : (
              <Play aria-hidden="true" className="h-5 w-5" />
            )}
            {speech.status === "playing"
              ? t("pause")
              : speech.status === "paused"
                ? t("resume")
                : t("play")}
          </button>
          <button
            type="button"
            onClick={speech.stop}
            disabled={!reading}
            aria-label={t("stop")}
            title={t("stop")}
            className={iconButton}
          >
            <Square aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => speech.seek(speech.index - 1)}
            disabled={!reading || speech.index === 0}
            aria-label={t("previous")}
            title={t("previous")}
            className={iconButton}
          >
            <SkipBack aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => speech.seek(speech.index + 1)}
            disabled={!reading || speech.index >= sentences.length - 1}
            aria-label={t("next")}
            title={t("next")}
            className={iconButton}
          >
            <SkipForward aria-hidden="true" className="h-5 w-5" />
          </button>
          <p className="ml-auto text-xs text-muted">{t("shortcut")}</p>
        </div>
        {useCloud && speech.status === "playing" && cloudSpeech.waiting && (
          <p className="text-sm text-muted">{t("aiGenerating")}</p>
        )}
        {sentences.length > 0 && (
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={sentences.length}
              step={1}
              value={Math.min(speech.index + 1, sentences.length)}
              aria-label={t("sentence")}
              aria-valuetext={t("progress", {
                current: speech.index + 1,
                total: sentences.length,
              })}
              onChange={(e) => speech.seek(Number(e.target.value) - 1)}
              className="flex-1 accent-brand-solid"
            />
            <span className="shrink-0 text-xs tabular-nums text-muted">
              {t("progress", {
                current: number(speech.index + 1),
                total: number(sentences.length),
              })}
            </span>
          </div>
        )}
        {!text.trim() && <p className="text-sm text-muted">{t("emptyText")}</p>}
        <p role="status" aria-live="polite" className="sr-only">
          {statusText}
        </p>
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        {mp3 ? (
          <div className="flex flex-col gap-2">
            <ProgressBar
              value={mp3.done / Math.max(1, mp3.total)}
              label={t("mp3Generating", {
                current: number(Math.min(mp3.done + 1, mp3.total)),
                total: number(mp3.total),
              })}
            />
            <button
              type="button"
              onClick={() => mp3.controller.abort()}
              className={`self-start ${buttonSecondary}`}
            >
              {t("cancel")}
            </button>
          </div>
        ) : cloudOn ? (
          <button
            type="button"
            onClick={() => void downloadMp3()}
            disabled={sentences.length === 0 || busy}
            className={`self-start ${buttonSecondary}`}
          >
            <Download aria-hidden="true" className="h-5 w-5" />
            {t("downloadMp3")}
          </button>
        ) : null}
        {cloud !== null && (
          <p className="text-xs text-muted" data-testid="tts-mp3-note">
            {cloudOn
              ? t("mp3HintCloud")
              : cloudListed
                ? t("cloudUnavailable")
                : t("mp3Soon")}
          </p>
        )}
        {mp3Notice && <p className="text-sm text-muted">{mp3Notice}</p>}
      </div>
    </div>
  );
}

/** Plays a cloud voice's static sample (fetched only when pressed). */
function CloudSample({ src, label }: { src: string; label: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), [src]);
  return (
    <button
      type="button"
      onClick={() => {
        audio.current?.pause();
        audio.current = new Audio(src);
        void audio.current.play().catch(() => {});
      }}
      className="inline-flex items-center gap-1 self-start rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-brand-soft"
    >
      <Play aria-hidden="true" className="h-3 w-3" />
      {label}
    </button>
  );
}

/** "Woman 1 · United States": numbered per gender, with the accent's region. */
function cloudVoiceName(
  voice: (typeof cloudVoices)[TtsLanguage][number],
  all: readonly (typeof cloudVoices)[TtsLanguage][number][],
  locale: string,
  t: (key: "aiVoiceFemale" | "aiVoiceMale", values: { n: number }) => string,
): string {
  const n = all.filter((v) => v.gender === voice.gender).indexOf(voice) + 1;
  const name = t(voice.gender === "female" ? "aiVoiceFemale" : "aiVoiceMale", {
    n,
  });
  const region = voice.languageCode.split("-")[1];
  let regionName: string | undefined;
  try {
    regionName = region
      ? new Intl.DisplayNames([locale], { type: "region" }).of(region)
      : undefined;
  } catch {
    regionName = region;
  }
  return regionName ? `${name} · ${regionName}` : name;
}

const iconButton =
  "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border-strong bg-surface text-foreground hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50";

/** The text while it is read: the sentence highlighted (and its word, when known), kept in view. */
function ReadingView({
  text,
  sentence,
  word,
  label,
}: {
  text: string;
  sentence?: { start: number; end: number };
  word: { start: number; end: number } | null;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);

  useEffect(() => {
    const container = box.current;
    const el = mark.current;
    if (!container || !el) return;
    const top = el.offsetTop - container.offsetTop;
    if (
      top < container.scrollTop ||
      top + el.offsetHeight > container.scrollTop + container.clientHeight
    ) {
      const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)")
        .matches;
      container.scrollTo({
        top: Math.max(0, top - container.clientHeight / 3),
        behavior: smooth ? "smooth" : "auto",
      });
    }
  }, [sentence]);

  if (!sentence) return null;
  const inWord =
    word && word.start >= sentence.start && word.end <= sentence.end
      ? word
      : null;
  return (
    <div
      ref={box}
      role="region"
      aria-label={label}
      tabIndex={0}
      data-testid="tts-reading"
      className={`h-72 overflow-y-auto whitespace-pre-wrap py-2 leading-relaxed ${field}`}
    >
      {text.slice(0, sentence.start)}
      <mark
        ref={mark}
        data-testid="tts-current"
        className="rounded bg-brand-soft px-0.5 text-foreground"
      >
        {inWord ? (
          <>
            {text.slice(sentence.start, inWord.start)}
            <span
              data-testid="tts-word"
              className="underline decoration-brand decoration-2 underline-offset-4"
            >
              {text.slice(inWord.start, inWord.end)}
            </span>
            {text.slice(inWord.end, sentence.end)}
          </>
        ) : (
          text.slice(sentence.start, sentence.end)
        )}
      </mark>
      {text.slice(sentence.end)}
    </div>
  );
}
