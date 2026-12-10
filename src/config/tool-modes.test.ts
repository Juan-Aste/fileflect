import { describe, expect, it } from "vitest";
import { familyOf } from "./families";
import { modeSiblings, unifiedTools } from "./tool-modes";
import { tools } from "./tools";

describe("unified tools", () => {
  it("are made of existing tools of one family, each in one unified tool", () => {
    const seen = new Set<string>();
    for (const members of Object.values(unifiedTools)) {
      const families = new Set(members.map((id) => familyOf(id)?.id));
      expect(families.size).toBe(1);
      for (const id of members) {
        expect(tools[id], id).toBeDefined();
        expect(seen.has(id), id).toBe(false);
        seen.add(id);
      }
    }
  });

  it("give each mode its siblings, and nothing to a tool that is not unified", () => {
    expect(modeSiblings("rotate-pdf")).toEqual(["organize-pdf", "delete-pdf-pages", "extract-pdf-pages"]);
    expect(modeSiblings("merge-pdf")).toEqual([]);
    expect(modeSiblings("yaml-to-json")).toEqual(["json-to-csv", "csv-to-json", "json-to-yaml", "json-to-toml", "toml-to-json", "json-to-xml", "xml-to-json"]);
  });

  it("put every data conversion page in the data converter", () => {
    expect([...unifiedTools["data-convert"]].sort()).toEqual(
      ["json-to-csv", "csv-to-json", "json-to-yaml", "yaml-to-json", "json-to-toml", "toml-to-json", "json-to-xml", "xml-to-json"].sort(),
    );
  });

  it("put every spreadsheet page in the spreadsheet tool", () => {
    expect([...unifiedTools.sheets].sort()).toEqual(
      ["spreadsheet-converter", "excel-to-csv", "csv-to-excel", "xls-to-xlsx", "excel-to-ods", "ods-to-excel", "excel-to-json", "json-to-excel", "merge-excel", "split-excel"].sort(),
    );
    expect(modeSiblings("merge-excel")).toContain("split-excel");
  });

  it("put converting, trimming, adjusting and normalizing audio in one tool, with joining apart", () => {
    expect(modeSiblings("trim-audio")).toEqual(["audio-converter", "adjust-audio", "normalize-audio"]);
    expect(modeSiblings("join-audio")).toEqual([]);
  });

  it("put converting and syncing subtitles in one tool", () => {
    expect(modeSiblings("subtitle-sync")).toEqual(["subtitle-converter"]);
  });
});
