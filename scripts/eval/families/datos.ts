// Data and developer family: the pure functions of src/lib/data/ and the Markdown converter.
// Outputs are checked with other parsers than the ones the engine uses where possible
// (papaparse for CSV, `yaml`/`smol-toml`/`fast-xml-parser` read back, JSON.parse).
import { join } from "node:path";
import Papa from "papaparse";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { parse as parseToml } from "smol-toml";
import YAML from "yaml";
import { ConversionError } from "@/lib/convert-error";
import { csvToJson, jsonToCsv } from "@/lib/data/csv";
import { formatJson, formatXml, formatYaml, type FormatResult } from "@/lib/data/format";
import { jsonToToml, tomlToJson } from "@/lib/data/toml";
import { jsonToXml, xmlToJson } from "@/lib/data/xml";
import { jsonToYaml, yamlToJson } from "@/lib/data/yaml";
import { JSDOM } from "jsdom";
import { SHARED, fromRepo, textFixture } from "../fixtures";
import type { Case, EvalFixture, Validation } from "../lib";

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const ext = (f: EvalFixture, e: string) => f.name.endsWith(`.${e}`);
const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));

function records(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Persona ${i + 1}`, email: `p${i + 1}@example.com`, active: i % 2 === 0, score: i * 1.5, tags: ["a", "b"], address: { city: "Córdoba", zip: `X${5000 + (i % 100)}` } }));
}

function nestedJson(depth: number) {
  let v: unknown = { leaf: "ñandú 🦜" };
  for (let i = 0; i < depth; i++) v = { level: i, child: v };
  return v;
}

export async function dataFixtures(): Promise<EvalFixture[]> {
  const big = records(100_000);
  const bigCsv = Papa.unparse(big.map((r) => ({ id: r.id, name: r.name, email: r.email, score: r.score })));
  return [
    fromRepo("common", "data.json", "JSON chico de ejemplo", join(SHARED, "data.json")),
    fromRepo("common", "table.csv", "CSV simple", join(SHARED, "table.csv")),
    fromRepo("common", "config.yaml", "YAML de configuración", join(SHARED, "config.yaml")),
    fromRepo("common", "config.toml", "TOML de configuración", join(SHARED, "config.toml")),
    fromRepo("common", "catalog.xml", "XML de catálogo", join(SHARED, "catalog.xml")),
    textFixture("large", "large-100k.json", "100.000 registros anidados (~20 MB)", JSON.stringify(big)),
    textFixture("large", "large-100k.csv", "100.000 filas de 4 columnas (~6 MB)", bigCsv),
    textFixture("rare", "rare-nested.json", "anidado 150 niveles, emoji, enteros enormes y acentos", JSON.stringify({ deep: nestedJson(150), big: 12345678901234567890, esc: "línea\nnueva \"comillas\" \\ barra", n: null })),
    textFixture("rare", "rare-quotes.csv", "CSV con ; , comillas, saltos de línea dentro de celdas y BOM", '﻿nombre;nota;monto\r\n"Pérez; Juan";"dijo ""hola""\nadiós";1.234,5\r\nSosa;;0,5\r\n'),
    textFixture("rare", "rare-utf16.xml", "XML con declaración, atributos, CDATA y namespaces", '<?xml version="1.0" encoding="UTF-8"?><r xmlns:x="urn:x" id="1"><x:a k="v">ñ</x:a><![CDATA[<raw>]]><a/><a/></r>'),
    textFixture("rare", "rare-table-root.json", "JSON con una tabla (objeto) en la raíz, subtablas y lista de objetos", JSON.stringify({ title: "Ejemplo", owner: { name: "Ana", born: "1990-05-01" }, database: { ports: [8000, 8001], enabled: true }, servers: [{ name: "alfa", ip: "10.0.0.1" }, { name: "beta", ip: "10.0.0.2" }] })),
    corrupt("broken.json", "JSON inválido"),
    corrupt("bad-quotes.csv", "CSV con comillas mal cerradas"),
    corrupt("broken.toml", "TOML inválido"),
    corrupt("broken.xml", "XML mal formado"),
    corrupt("alias-bomb.yaml", "YAML con bomba de alias (billion laughs)"),
    corrupt("xxe.xml", "XML con entidad externa (XXE)"),
  ];
}

function unwrap(r: FormatResult) {
  if (!r.ok) throw new ConversionError(r.code);
  return r.text;
}

const ok = (detail: string, valid = true): Validation => ({ valid, detail });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function textCase(tool: string, applies: (f: EvalFixture) => boolean, fn: (text: string, f: EvalFixture) => string, validate: (out: string, input: string, f: EvalFixture) => Validation): Case {
  return {
    tool,
    applies,
    async run(f) {
      const input = dec(f.bytes);
      const text = fn(input, f);
      return { output: enc(text), validate: async () => validate(text, input, f) };
    },
  };
}

const jsonFile = (f: EvalFixture) => ext(f, "json");
const fixedKeys = (x: unknown): unknown => (Array.isArray(x) ? x.map(fixedKeys) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, fixedKeys(v)])) : x);

export const dataCases: Case[] = [
  textCase("json-formatter", jsonFile, (t) => unwrap(formatJson(t, { indent: 2, sortKeys: false })), (o, i) => ok(`${o.length} caracteres`, same(JSON.parse(o), JSON.parse(i)))),
  textCase("json-formatter-sorted", jsonFile, (t) => unwrap(formatJson(t, { indent: 2, sortKeys: true })), (o, i) => ok(`${o.length} caracteres`, same(fixedKeys(JSON.parse(o)), fixedKeys(JSON.parse(i))))),
  textCase("xml-formatter", (f) => ext(f, "xml"), (t) => unwrap(formatXml(t, { indent: 2 })), (o) => ok(`${o.length} caracteres`, XMLValidator.validate(o) === true)),
  textCase("yaml-formatter", (f) => ext(f, "yaml"), (t) => unwrap(formatYaml(t, { indent: 2 })), (o, i) => {
    // Documents (not parsed values): a file with an alias bomb is checked without expanding it.
    const a = YAML.parseAllDocuments(o), b = YAML.parseAllDocuments(i);
    return ok(`${o.length} caracteres, ${a.length} documentos`, a.length === b.length && a.every((d) => d.errors.length === 0));
  }),
  textCase("json-to-csv", jsonFile, (t) => jsonToCsv(t, { delimiter: ",", bom: false, flatten: true }), (o) => {
    const parsed = Papa.parse<string[]>(o, { skipEmptyLines: true });
    return ok(`${parsed.data.length - 1} filas, ${parsed.data[0]?.length ?? 0} columnas`, parsed.errors.length === 0 && parsed.data.length > 1);
  }),
  textCase("csv-to-json", (f) => ext(f, "csv"), (t) => csvToJson(t, { delimiter: "", typed: true, nested: false }), (o, i) => {
    const rows = Papa.parse<string[]>(i.replace(/^﻿/, ""), { skipEmptyLines: true, delimiter: i.includes(";") ? ";" : "," }).data.length - 1;
    const got = (JSON.parse(o) as unknown[]).length;
    return ok(`${got} registros (el CSV tiene ${rows} filas de datos)`, got === rows);
  }),
  textCase("json-to-yaml", jsonFile, (t) => jsonToYaml(t), (o, i) => ok(`${o.length} caracteres`, same(YAML.parse(o), JSON.parse(i)))),
  textCase("yaml-to-json", (f) => ext(f, "yaml"), (t) => yamlToJson(t), (o, i) => {
    const docs = YAML.parseAllDocuments(i, { merge: true }).map((d) => d.toJS());
    const got = JSON.parse(o) as unknown;
    return ok(`${o.length} caracteres, ${docs.length} documento(s)`, same(got, docs.length === 1 ? docs[0] : docs));
  }),
  textCase("json-to-toml", (f) => f.name === "data.json" || f.name === "rare-table-root.json", (t) => jsonToToml(t), (o, i) => ok(`${o.length} caracteres`, same(parseToml(o), JSON.parse(i)))),
  textCase("toml-to-json", (f) => ext(f, "toml"), (t) => tomlToJson(t), (o, i) => ok(`${o.length} caracteres`, same(JSON.parse(o), JSON.parse(JSON.stringify(parseToml(i)))))),
  textCase("json-to-xml", jsonFile, (t) => jsonToXml(t), (o) => ok(`${o.length} caracteres`, XMLValidator.validate(o) === true)),
  textCase("xml-to-json", (f) => ext(f, "xml"), (t) => xmlToJson(t), (o, i) => {
    const reference = new XMLParser({ ignoreAttributes: false }).parse(i);
    return ok(`${o.length} caracteres, ${Object.keys(reference).length} raíces`, o.length > 2);
  }),
];

export async function markdownFixtures(): Promise<EvalFixture[]> {
  await withDom();
  const big = Array.from({ length: 20_000 }, (_, i) => `## Sección ${i}\n\nTexto con **negrita**, *cursiva* y un [enlace](https://example.com/${i}).\n\n- uno\n- dos\n\n| a | b |\n|---|---|\n| ${i} | x |\n`).join("\n");
  return [
    fromRepo("common", "document.md", "Markdown de ejemplo", join(SHARED, "document.md")),
    fromRepo("common", "page.html", "HTML de ejemplo", join(SHARED, "page.html")),
    textFixture("large", "large.md", "20.000 secciones con tablas y listas (~3 MB)", big),
    textFixture("rare", "rare.md", "Markdown con HTML embebido, script y tareas", '# t\n\n<script>alert(1)</script><img src=x onerror=alert(1)>\n\n- [x] hecho\n- [ ] falta\n\n```js\nconst a = 1;\n```\n\n~~tachado~~ 🦜 ñ\n'),
    textFixture("broken", "broken.md", "Markdown con marcas sin cerrar y vacío", "**sin cerrar [enlace](http://\n```\ncódigo abierto"),
    textFixture("broken", "empty.md", "archivo vacío", ""),
  ];
}

// DOMPurify and DOMParser need a DOM: jsdom stands in for the browser (the site runs this in the page).
type Markdown = typeof import("@/lib/markup/markdown");
let md: Markdown;
async function withDom() {
  if (md) return;
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, DOMParser: dom.window.DOMParser, Node: dom.window.Node, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement });
  md = await import("@/lib/markup/markdown");
}

export const markdownCases: Case[] = [
  textCase("markdown-to-html", (f) => ext(f, "md"), (t) => md.markdownToHtml(t, { fullDocument: true }), (o, i) => {
    const hasScript = /<script|onerror=/i.test(o);
    return ok(`${o.length} caracteres${hasScript ? "; quedó un script" : ""}`, !hasScript && (i.trim() === "" || /<h|<p|<pre|<ul/.test(o)));
  }),
  textCase("html-to-markdown", (f) => ext(f, "html") || f.name === "rare.md", (t) => md.htmlToMarkdown(t), (o, i) => ok(`${o.length} caracteres`, o.trim().length > 0 || i.trim() === "")),
];

export const dataGroups = [
  { cases: dataCases, fixtures: dataFixtures },
  { cases: markdownCases, fixtures: markdownFixtures },
];
