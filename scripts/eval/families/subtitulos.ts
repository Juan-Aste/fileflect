// Subtitle family: convert (SRT/VTT/ASS/SSA) and sync with src/lib/subtitle.
// Validator: the cue count and the first/last start time must survive (except for dropped cues),
// and the output must be detected as the target format.
import { join } from "node:path";
import { convertSubtitles, detectSubtitleFormat, parseSubtitles, subtitleFormats, syncSubtitles, type SubtitleFormat } from "@/lib/subtitle/subtitle";
import { SHARED, fromRepo, textFixture } from "../fixtures";
import type { Case, EvalFixture } from "../lib";

const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const enc = (s: string) => new TextEncoder().encode(s);

const ts = (ms: number) => {
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
};

export async function subtitleFixtures(): Promise<EvalFixture[]> {
  const big = Array.from({ length: 50_000 }, (_, i) => `${i + 1}\n${ts(i * 2500)} --> ${ts(i * 2500 + 2000)}\nLínea número ${i + 1}\nsegunda línea con <i>cursiva</i>\n`).join("\n");
  return [
    fromRepo("common", "subtitles.srt", "SRT de ejemplo", join(SHARED, "subtitles.srt")),
    fromRepo("common", "subtitles.vtt", "VTT de ejemplo", join(SHARED, "subtitles.vtt")),
    fromRepo("common", "subtitles.ass", "ASS de ejemplo", join(SHARED, "subtitles.ass")),
    fromRepo("common", "subtitles.ssa", "SSA de ejemplo", join(SHARED, "subtitles.ssa")),
    textFixture("large", "large-50k-cues.srt", "50.000 subtítulos con cursiva (~5 MB, ~35 horas)", big),
    fromRepo("rare", "subtitles-latin1.srt", "SRT guardado en Latin-1 (acentos)", join(SHARED, "subtitles-latin1.srt")),
    textFixture("rare", "rare-overlap.vtt", "VTT con identificadores, estilos, posiciones, solapes y horas > 99", "WEBVTT\n\nNOTE comentario\n\nintro\n00:00:01.000 --> 00:00:04.000 line:90% align:start\n<v Ana>Hola <b>mundo</b></v>\n\n00:00:03.000 --> 00:00:05.500\nSolapado\n\n100:00:00.000 --> 100:00:02.000\nMuy tarde\n"),
    fromRepo("broken", "broken.srt", "SRT roto", join(SHARED, "corrupt", "broken.srt")),
    textFixture("broken", "garbage.srt", "texto que no es un subtítulo", "esto no\ntiene tiempos\n"),
    textFixture("broken", "empty.srt", "archivo vacío", ""),
  ];
}

function text(f: EvalFixture) {
  return dec(f.bytes);
}

const convertCase = (to: SubtitleFormat): Case => ({
  tool: `subtitle-convert-to-${to}`,
  async run(f) {
    const input = text(f);
    const result = convertSubtitles(input, to);
    const before = parseSubtitles(input);
    return {
      output: enc(result.text),
      async validate() {
        const after = parseSubtitles(result.text);
        const same = after.cues.length === before.cues.length && after.format === to && Math.abs((after.cues.at(-1)?.start ?? 0) - (before.cues.at(-1)?.start ?? 0)) <= 10; // ASS/SSA keep centiseconds
        return { valid: same && detectSubtitleFormat(result.text) === to, detail: `${before.format}→${after.format}, ${after.cues.length}/${before.cues.length} subtítulos${result.lostStyling ? ", pierde estilos (avisa)" : ""}` };
      },
    };
  },
});

export const subtitleCases: Case[] = [
  ...subtitleFormats.map(convertCase),
  {
    tool: "subtitle-sync-offset",
    async run(f) {
      const input = text(f);
      const before = parseSubtitles(input);
      const result = syncSubtitles(input, { offsetMs: 1500 });
      return {
        output: enc(result.text),
        async validate() {
          const after = parseSubtitles(result.text);
          const shift = (after.cues[0]?.start ?? 0) - (before.cues[0]?.start ?? 0);
          return { valid: result.format === before.format && after.cues.length === before.cues.length && shift === 1500, detail: `formato ${result.format} intacto, corrimiento ${shift} ms, ${after.cues.length} subtítulos` };
        },
      };
    },
  },
  {
    tool: "subtitle-sync-fps",
    async run(f) {
      const input = text(f);
      const before = parseSubtitles(input);
      const result = syncSubtitles(input, { offsetMs: 0, fps: { from: 23.976, to: 25 } });
      return {
        output: enc(result.text),
        async validate() {
          const after = parseSubtitles(result.text);
          return { valid: after.cues.length === before.cues.length, detail: `${after.cues.length} subtítulos, último inicio ${before.cues.at(-1)?.start}→${after.cues.at(-1)?.start} ms` };
        },
      };
    },
  },
];

export const subtitleGroups = [{ cases: subtitleCases, fixtures: subtitleFixtures }];
