import type { ToolId } from "./tools";

// Unified tools (phase 20): one component with modes, where each tool page
// keeps its own URL, texts and canonical and just opens the component in its
// mode. The user can switch modes without losing the loaded file, so a tool
// page also needs its siblings' button texts (see toolMessages).

export const unifiedTools = {
  "pdf-pages": ["organize-pdf", "rotate-pdf", "delete-pdf-pages", "extract-pdf-pages"],
  "data-convert": ["json-to-csv", "csv-to-json", "json-to-yaml", "yaml-to-json", "json-to-toml", "toml-to-json", "json-to-xml", "xml-to-json"],
  audio: ["audio-converter", "trim-audio", "adjust-audio", "normalize-audio"],
  subtitles: ["subtitle-converter", "subtitle-sync"],
  sheets: [
    "spreadsheet-converter", "excel-to-csv", "csv-to-excel", "xls-to-xlsx", "excel-to-ods", "ods-to-excel", "excel-to-json", "json-to-excel", "merge-excel", "split-excel",
  ],
} as const satisfies Record<string, readonly ToolId[]>;

export type UnifiedToolId = keyof typeof unifiedTools;

/** The other tools that are modes of the same unified tool as `id` (empty if it is not unified). */
export function modeSiblings(id: string): ToolId[] {
  for (const members of Object.values(unifiedTools) as readonly (readonly ToolId[])[]) {
    if (members.includes(id as ToolId)) return members.filter((m) => m !== id);
  }
  return [];
}
