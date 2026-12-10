import { describe, expect, it } from "vitest";
import { parse as parseToml } from "smol-toml";
import YAML from "yaml";
import { csvToJson, jsonToCsv, type CsvToJsonOptions, type JsonToCsvOptions } from "./csv";
import { choosePair, convertPair, dataFormats, formatOfName, pairSteps, pairTool, pairTools, type DataStep, type PairOptions } from "./convert-pair";
import { jsonToToml, tomlToJson } from "./toml";
import { jsonToXml, xmlToJson } from "./xml";
import { jsonToYaml, yamlToJson } from "./yaml";

// The pure engines the data worker runs, so a composed pair is tested end to end.
const engines: Record<DataStep, (text: string, options: never) => string> = {
  jsonToCsv: jsonToCsv as (text: string, options: never) => string,
  csvToJson: csvToJson as (text: string, options: never) => string,
  jsonToYaml,
  yamlToJson,
  jsonToToml,
  tomlToJson,
  jsonToXml,
  xmlToJson,
};
const run = async (step: DataStep, input: string, options: JsonToCsvOptions | CsvToJsonOptions | undefined) =>
  engines[step](input, options as never);
const options: PairOptions = {
  toCsv: { delimiter: ",", bom: false, flatten: true },
  fromCsv: { delimiter: "", typed: true, nested: true },
};
const convert = (from: Parameters<typeof pairSteps>[0], to: Parameters<typeof pairSteps>[1], input: string, opts = options) =>
  convertPair(from, to, input, opts, run);

describe("data converter pairs", () => {
  it("run the eight pairs with a page in one step, the others through JSON", () => {
    for (const [id, [from, to]] of Object.entries(pairTools)) {
      expect(pairSteps(from, to), id).toHaveLength(1);
      expect(pairTool(from, to)).toBe(id);
    }
    expect(pairSteps("yaml", "csv")).toEqual(["yamlToJson", "jsonToCsv"]);
    expect(pairSteps("csv", "xml")).toEqual(["csvToJson", "jsonToXml"]);
    expect(pairSteps("toml", "yaml")).toEqual(["tomlToJson", "jsonToYaml"]);
    expect(pairSteps("json", "json")).toEqual([]);
    expect(pairTool("yaml", "csv")).toBeNull();
    // Every pair of different formats can be converted.
    for (const from of dataFormats) for (const to of dataFormats) if (from !== to) expect(pairSteps(from, to).length).toBeGreaterThan(0);
  });

  it("gives a page's pair exactly its engine's output", async () => {
    const json = '[{"a": 1, "b": {"c": "x"}}]';
    const csv: JsonToCsvOptions = { delimiter: ";", bom: true, flatten: true };
    expect(await convert("json", "csv", json, { ...options, toCsv: csv })).toBe(jsonToCsv(json, csv));
    expect(await convert("json", "yaml", json)).toBe(jsonToYaml(json));
    expect(await convert("xml", "json", "<a><b>1</b></a>")).toBe(xmlToJson("<a><b>1</b></a>"));
  });

  it("YAML → CSV keeps the CSV options (delimiter, BOM, nested columns)", async () => {
    const yaml = "- name: Ana\n  address:\n    city: Lima\n- name: Zoë\n  address:\n    city: Quito\n";
    const out = await convert("yaml", "csv", yaml, { ...options, toCsv: { delimiter: ";", bom: true, flatten: true } });
    expect(out).toBe("\ufeffname;address.city\r\nAna;Lima\r\nZoë;Quito\r\n");
    const notFlat = await convert("yaml", "csv", yaml, { ...options, toCsv: { delimiter: ",", bom: false, flatten: false } });
    expect(notFlat.split(/\r?\n/)[0]).toBe("name,address");
  });

  it("CSV → XML and CSV → YAML read types and dotted columns", async () => {
    const csv = "id;name;tag.0\n1;Ana;a\n2;Leo;b\n";
    const yaml = YAML.parse(await convert("csv", "yaml", csv));
    expect(yaml).toEqual([
      { id: 1, name: "Ana", tag: ["a"] },
      { id: 2, name: "Leo", tag: ["b"] },
    ]);
    const asText = YAML.parse(await convert("csv", "yaml", csv, { ...options, fromCsv: { delimiter: ";", typed: false, nested: false } }));
    expect(asText[0]).toEqual({ id: "1", name: "Ana", "tag.0": "a" });
    const xml = await convert("csv", "xml", csv);
    expect(xml).toContain("<name>Ana</name>");
    expect(JSON.parse(xmlToJson(xml))).toBeTruthy();
  });

  it("TOML ↔ YAML through JSON, and TOML's own limits are kept", async () => {
    const toml = 'title = "Demo"\n\n[owner]\nname = "Ana"\n';
    expect(YAML.parse(await convert("toml", "yaml", toml))).toEqual({ title: "Demo", owner: { name: "Ana" } });
    expect(parseToml(await convert("yaml", "toml", "title: Demo\nowner:\n  name: Ana\n"))).toEqual({ title: "Demo", owner: { name: "Ana" } });
    // A list has no TOML form: the engine's own error comes through.
    await expect(convert("csv", "toml", "a\n1\n")).rejects.toThrow();
  });

  it("stops between steps when cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(convertPair("yaml", "csv", "a: 1", options, run, controller.signal)).rejects.toBeDefined();
  });

  it("knows a file's format by its name and swaps when a side takes the other's format", () => {
    expect(formatOfName("a.JSON")).toBe("json");
    expect(formatOfName("t.tsv")).toBe("csv");
    expect(formatOfName("t.tab")).toBe("csv");
    expect(formatOfName("c.yml")).toBe("yaml");
    expect(formatOfName("c.toml")).toBe("toml");
    expect(formatOfName("c.xml")).toBe("xml");
    expect(formatOfName("notes.txt")).toBeNull();
    expect(formatOfName("README")).toBeNull();
    expect(choosePair(["json", "csv"], "from", "yaml")).toEqual(["yaml", "csv"]);
    expect(choosePair(["json", "csv"], "from", "csv")).toEqual(["csv", "json"]);
    expect(choosePair(["json", "csv"], "to", "json")).toEqual(["csv", "json"]);
    expect(choosePair(["json", "csv"], "to", "xml")).toEqual(["json", "xml"]);
  });
});
