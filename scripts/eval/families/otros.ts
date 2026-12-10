// Fonts, DXF/CAD, 3D models and archives: the engine functions without the interface.
// Validators: fontkit (fonts), SVG/PDF parsing (CAD), three.js round trip counts (3D),
// fflate/system `tar` (archives).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as fontkit from "fontkit";
import { gunzipSync, unzipSync, zipSync } from "fflate";
import { compress, decompress } from "woff2-encoder";
import { createArchive, type ArchiveEntry, type ArchiveFormat } from "@/lib/archive/create";
import { detectArchive, extractArchive } from "@/lib/archive/extract";
import { convertDxf } from "@/lib/cad/convert";
import { convertFont, type FontContainer } from "@/lib/font/font";
import { convertModel } from "@/lib/model3d/convert";
import { modelInputs, modelTargets, type ModelInput } from "@/lib/model3d/options";
import { SHARED, fromRepo, textFixture } from "../fixtures";
import type { Case, EvalFixture } from "../lib";

const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));
const ext = (f: EvalFixture) => f.name.slice(f.name.lastIndexOf(".") + 1);

// ---------- fonts ----------
export async function fontFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "font.ttf", "TrueType", join(SHARED, "font.ttf")),
    fromRepo("common", "font.woff2", "WOFF2 con contornos CFF", join(SHARED, "font.woff2")),
    fromRepo("common", "font.woff", "WOFF", join(SHARED, "font.woff")),
    fromRepo("rare", "font.otf", "OpenType CFF", join(SHARED, "font.otf")),
    corrupt("truncated.woff2", "WOFF2 cortado"),
    corrupt("bomb.woff", "WOFF que declara un tamaño enorme al descomprimir"),
  ];
}
const fontCase = (to: FontContainer): Case => ({
  tool: `font-to-${to === "sfnt" ? "ttf-otf" : to}`,
  async run(f) {
    const { bytes, flavor } = await convertFont(f.bytes, to, async () => ({ compress, decompress }));
    return {
      output: bytes,
      async validate() {
        // The output must be a font fontkit can read (WOFF/WOFF2/sfnt), with glyphs.
        const font = fontkit.create(Buffer.from(bytes)) as fontkit.Font;
        const glyph = font.glyphForCodePoint(65);
        return { valid: font.numGlyphs > 0 && font.hasGlyphForCodePoint(65) && glyph.path.commands.length > 0, detail: `${flavor}, ${font.numGlyphs} glifos, «A» tiene ${glyph.path.commands.length} comandos` };
      },
    };
  },
});
export const fontCases: Case[] = (["sfnt", "woff", "woff2"] as const).map(fontCase);

// ---------- DXF / CAD ----------
export async function cadFixtures(): Promise<EvalFixture[]> {
  const lines = Array.from({ length: 20_000 }, (_, i) => `0\nLINE\n8\n0\n10\n${i}\n20\n0\n11\n${i + 1}\n21\n${(i % 50) + 1}\n`).join("");
  return [
    fromRepo("common", "plan.dxf", "plano DXF de ejemplo", join(SHARED, "plan.dxf")),
    textFixture("large", "large-20k-lines.dxf", "20.000 líneas sueltas", `0\nSECTION\n2\nENTITIES\n${lines}0\nENDSEC\n0\nEOF\n`),
    corrupt("hidden.dxf", "DXF con capa oculta"),
    corrupt("self-insert.dxf", "bloque que se inserta a sí mismo (recursión)"),
    corrupt("binary.dxf", "DXF binario (no soportado)"),
    corrupt("truncated.dxf", "DXF cortado"),
    corrupt("not-a-dxf.dxf", "archivo que no es DXF"),
  ];
}
const dxfCase = (to: "svg" | "pdf"): Case => ({
  tool: `dxf-to-${to}`,
  async run(f) {
    const r = await convertDxf(f.bytes, { to, background: true, pngWidth: 1000, page: "a4", title: f.name });
    return {
      output: r.data,
      async validate() {
        if (to === "svg") {
          const svg = new TextDecoder().decode(r.data);
          return { valid: svg.startsWith("<svg") || svg.includes("<svg"), detail: `${r.shapes} trazos, ${r.texts} textos, omitidos ${JSON.stringify(r.skipped)}` };
        }
        const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
        const task = getDocument({ data: r.data.slice(), verbosity: 0 });
        const doc = await task.promise;
        try {
          const page = await doc.getPage(1);
          const ops = await page.getOperatorList();
          return { valid: doc.numPages === 1 && ops.fnArray.length > 0, detail: `${r.shapes} trazos, ${ops.fnArray.length} operaciones, omitidos ${JSON.stringify(r.skipped)}` };
        } finally {
          await task.destroy();
        }
      },
    };
  },
});
export const cadCases: Case[] = [dxfCase("svg"), dxfCase("pdf")];

// ---------- 3D ----------
// three.js loaders/exporters need FileReader, ProgressEvent and DOMParser: jsdom stands in for the page.
async function withDom() {
  const { JSDOM } = await import("jsdom");
  const w = new JSDOM("<!doctype html><html><body></body></html>").window;
  Object.assign(globalThis, { window: w, document: w.document, DOMParser: w.DOMParser, FileReader: w.FileReader, Blob: w.Blob, ProgressEvent: w.ProgressEvent, Node: w.Node });
}

export async function modelFixtures(): Promise<EvalFixture[]> {
  await withDom();
  const kinds: [string, string][] = [["cube.stl", "STL binario"], ["cube-ascii.stl", "STL ASCII"], ["pyramid.obj", "OBJ"], ["tetra.glb", "GLB"], ["tetra.gltf", "glTF"], ["tetra.ply", "PLY"], ["tetra.dae", "COLLADA"], ["pyramid.fbx", "FBX"], ["cubes.3mf", "3MF"]];
  const common = kinds.map(([n, note]) => fromRepo("common", n, note, join(SHARED, n)));
  // A big STL: a grid of 60.000 triangles, binary.
  const tris = 60_000;
  const stl = new Uint8Array(84 + tris * 50);
  new DataView(stl.buffer).setUint32(80, tris, true);
  const v = new DataView(stl.buffer);
  for (let i = 0; i < tris; i++) {
    const o = 84 + i * 50;
    const x = i % 300, y = Math.floor(i / 300);
    [x, y, 0, x + 1, y, 0, x, y + 1, 0].forEach((n, k) => v.setFloat32(o + 12 + k * 4, n, true));
  }
  return [
    ...common,
    { kind: "large", name: "large-60k-triangles.stl", note: "60.000 triángulos (3 MB)", bytes: stl, source: "generated" },
    corrupt("cube-truncated.stl", "STL cortado"),
    corrupt("not-a-model.obj", "texto que no es OBJ"),
    corrupt("bad-magic.glb", "GLB con cabecera mala"),
    corrupt("truncated.fbx", "FBX cortado"),
    corrupt("old-version.fbx", "FBX de versión vieja"),
    corrupt("truncated.3mf", "3MF cortado"),
    corrupt("entity.dae", "COLLADA con entidades externas"),
  ];
}
const modelInput = (f: EvalFixture): ModelInput | null => (modelInputs as readonly string[]).includes(ext(f)) ? (ext(f) as ModelInput) : null;
const modelCase = (to: (typeof modelTargets)[number]): Case => ({
  tool: `model3d-to-${to}`,
  applies: (f) => modelInput(f) !== null,
  async run(f) {
    const r = await convertModel(f.bytes, modelInput(f)!, to);
    return {
      output: r.data,
      async validate() {
        // Round trip: the output must load again with the same triangle count.
        const back = await convertModel(r.data, to, "stl");
        return { valid: back.triangles === r.triangles && r.triangles > 0, detail: `${r.meshes} mallas, ${r.triangles} triángulos, vuelta ${back.triangles}` };
      },
    };
  },
});
export const modelCases: Case[] = modelTargets.map(modelCase);

// ---------- archives ----------
const text = (s: string) => new TextEncoder().encode(s);
export async function archiveFixtures(): Promise<EvalFixture[]> {
  const files: Record<string, Uint8Array> = { "a.txt": text("hola\n".repeat(1000)), "dir/b.bin": new Uint8Array(100_000).map((_, i) => (i * 7) & 255), "ñandú/c.txt": text("ñ") };
  const many = Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [`f/${i}.txt`, text(`archivo ${i}\n`.repeat(20))]));
  const names = ["archive.zip", "archive.tar", "archive.tar.gz", "archive.7z", "archive-rar5.rar", "archive-rar4.rar", "legacy-cp437.zip"];
  void files;
  return [
    ...names.map((n) => fromRepo(n.includes("rar4") || n.includes("cp437") ? "rare" : "common", n, `archivo de ejemplo ${n}`, join(SHARED, n))),
    { kind: "large", name: "large-4000-files.zip", note: "4.000 archivos chicos en un ZIP", bytes: zipSync(many), source: "generated" },
    corrupt("truncated.zip", "ZIP cortado"),
    corrupt("truncated.7z", "7z cortado"),
    corrupt("truncated.rar", "RAR cortado"),
    corrupt("truncated.tar.gz", "tar.gz cortado"),
    corrupt("zip-slip.zip", "ZIP con rutas ../ (zip-slip)"),
    corrupt("bomb-declared.zip", "ZIP bomba (tamaño declarado enorme)"),
    corrupt("lying-size.zip", "ZIP cuyo tamaño declarado miente"),
    corrupt("symlink.zip", "ZIP con enlaces simbólicos"),
    corrupt("encrypted.zip", "ZIP con contraseña"),
    corrupt("encrypted.7z", "7z con contraseña"),
    corrupt("encrypted.rar", "RAR con contraseña"),
  ];
}
// 7z and RAR use libarchive.js (WASM + worker): they only run in the browser (21.2c).
export const extractCase: Case = {
  tool: "extract-archive",
  applies: (f) => !/(\.7z|\.rar)$/.test(f.name),
  async run(f) {
    const r = extractArchive(f.bytes, f.name);
    return {
      output: r.files.map((x) => x.data),
      async validate() {
        const unsafe = r.files.filter((x) => x.path.startsWith("/") || x.path.split("/").includes(".."));
        return { valid: r.files.length > 0 && unsafe.length === 0 && detectArchive(f.bytes) === (r.kind === "tgz" ? "gz" : r.kind) || (r.kind === "7z" || r.kind === "rar") && r.files.length > 0 && unsafe.length === 0, detail: `${r.kind}: ${r.files.length} archivos, ${r.skipped} omitidos, rutas inseguras ${unsafe.length}` };
      },
    };
  },
};
function archiveEntries(f: EvalFixture): ArchiveEntry[] {
  return [{ name: f.name, data: f.bytes, mtime: Date.UTC(2026, 0, 1) }, { name: "otro/nota ñ.txt", data: text("x"), mtime: Date.UTC(2026, 0, 1) }];
}
const createCase = (format: ArchiveFormat): Case => ({
  tool: `create-${format}`,
  applies: (f) => f.name === "archive.zip" || f.name === "large-4000-files.zip",
  async run(f) {
    const entries = archiveEntries(f);
    const out = createArchive(entries, { format, level: 6 });
    return {
      output: out,
      async validate() {
        if (format === "zip") {
          const z = unzipSync(out);
          return { valid: z[f.name]?.length === f.bytes.length, detail: `${Object.keys(z).length} entradas` };
        }
        const dir = mkdtempSync(join(tmpdir(), "eval-tar-"));
        try {
          const file = join(dir, format === "tar" ? "a.tar" : "a.tgz");
          writeFileSync(file, out);
          const list = execFileSync("tar", ["-tf", file], { encoding: "utf8" }).trim().split("\n");
          if (format === "tgz") gunzipSync(out);
          return { valid: list.length === entries.length, detail: `tar del sistema lista ${list.length} entradas` };
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      },
    };
  },
});
export const archiveCases: Case[] = [extractCase, createCase("zip"), createCase("tar"), createCase("tgz")];
