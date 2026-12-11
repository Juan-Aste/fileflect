// Remove background in the browser (phase 21.2c4): only time, memory and edge quality, with the photos of
// tests/fixtures/people. The diagnosis of the saw-tooth edges is task 21.4, not this one.
// Metrics of the cutout PNG (decoded with sharp): IoU against the reference mask, share of semi-transparent
// pixels on the border (0 % = a hard binary edge, which is what looks like saw teeth) and the length of the
// border in pixels relative to a smooth one.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { collect, pick, type BrowserCase, type Output } from "../browser";
import { ROOT, SHARED, fromRepo } from "../fixtures";
import type { EvalFixture, Validation } from "../lib";
import { go } from "./audiovideo";

const PEOPLE = join(SHARED, "people");
const gen = (kind: EvalFixture["kind"], name: string, note: string, bytes: Uint8Array): EvalFixture => ({ kind, name, note, bytes, source: "generated" });

export async function backgroundFixtures(): Promise<EvalFixture[]> {
  const person = fromRepo("common", "person.jpg", "retrato a medio cuerpo, 480 px de ancho, sobre rayas (dominio público, NASA)", join(PEOPLE, "person.jpg"));
  const meta = await sharp(Buffer.from(person.bytes)).metadata();
  const big = await sharp(Buffer.from(person.bytes)).resize({ width: 1920, kernel: "lanczos3" }).jpeg({ quality: 92 }).toBuffer();
  const huge = await sharp(Buffer.from(person.bytes)).resize({ width: 4000, kernel: "lanczos3" }).jpeg({ quality: 92 }).toBuffer();
  return [
    person,
    gen("large", "person-1920.jpg", `el mismo retrato ampliado a 1920 px de ancho (original ${meta.width}×${meta.height})`, new Uint8Array(big)),
    gen("large", "person-4000.jpg", "el mismo retrato ampliado a 4000 px de ancho", new Uint8Array(huge)),
    fromRepo("rare", "photo.jpg", "paisaje sin personas (el modo «Personas» no debería encontrar a nadie)", join(SHARED, "photo.jpg")),
    fromRepo("broken", "truncated.jpg", "JPG cortado", join(SHARED, "corrupt", "truncated.jpg")),
  ];
}

/** Border statistics of an alpha plane (RGBA PNG). */
export async function edgeStats(png: Uint8Array) {
  const { data, info } = await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const a = (x: number, y: number) => data[(y * w + x) * 4 + 3]!;
  let border = 0;
  let soft = 0;
  let band = 0;
  let transparent = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const v = a(x, y);
      if (v === 0) transparent++;
      if (v > 0 && v < 255) band++;
      // A border pixel has a neighbour on the other side of the 50 % line.
      const here = v >= 128;
      const edge = (a(x + 1, y) >= 128) !== here || (a(x, y + 1) >= 128) !== here || (a(x - 1, y) >= 128) !== here || (a(x, y - 1) >= 128) !== here;
      if (edge) {
        border++;
        if (v > 0 && v < 255) soft++;
      }
    }
  // Average width of the transition band (pixels that are neither fully opaque nor fully transparent) per pixel of border:
  // ~1 px or less is a hard, binary edge (what shows as saw teeth); 3 px or more is a feathered edge.
  return { width: w, height: h, border, soft, softShare: border ? soft / border : 0, bandWidth: border ? band / border : 0, transparentShare: transparent / (w * h) };
}

/** IoU of the cutout against the reference mask (scaled to the cutout's size). */
async function iou(png: Uint8Array): Promise<number> {
  const out = await sharp(Buffer.from(png)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const ref = await sharp(join(PEOPLE, "person-mask.png")).extractChannel(0).resize(out.info.width, out.info.height, { kernel: "lanczos3" }).raw().toBuffer();
  let inter = 0;
  let union = 0;
  for (let i = 0; i < ref.length; i++) {
    const p = out.data[i]! >= 128;
    const r = ref[i]! >= 128;
    if (p && r) inter++;
    if (p || r) union++;
  }
  return union ? inter / union : 0;
}

/** 4× zoom of the border of the first cutout over a flat colour: the evidence for 21.4. */
async function saveEdgeCrop(png: Uint8Array) {
  const { data, info } = await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  // Centre the crop on the left edge of the head: first opaque row from the top, a little below it.
  let top = 0;
  while (top < height && ![...Array(width).keys()].some((x) => data[(top * width + x) * 4 + 3]! >= 128)) top++;
  const row = Math.min(height - 1, top + Math.round(height * 0.04));
  let col = 0;
  while (col < width && data[(row * width + col) * 4 + 3]! < 128) col++;
  const w = Math.min(160, width);
  const h = Math.min(120, height);
  const left = Math.min(Math.max(0, col - Math.round(w / 2)), width - w);
  const topLeft = Math.min(Math.max(0, row - Math.round(h / 2)), height - h);
  const crop = await sharp(Buffer.from(png))
    .extract({ left, top: topLeft, width: w, height: h })
    .flatten({ background: "#ff00ff" })
    .resize({ width: 640, kernel: "nearest" })
    .png()
    .toBuffer();
  const dir = join(ROOT, "docs", "eval", "capturas");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "quitar-fondo-borde-person.png"), crop);
}

export const removeBackgroundCase: BrowserCase = {
  tool: "remove-background (modo Personas)",
  path: "/en/remove-background",
  async drive(page, f) {
    await pick(page, [f]);
    // «Cutout ready» (a status) or a message (no person / damaged) tells when the automatic step ended.
    const ready = page.getByRole("status").filter({ hasText: /Cutout ready/ });
    const problem = page.locator("main").getByText(/couldn't find a clear person|damaged or incomplete|The automatic mode needs WebGL|file is empty|password/i);
    const first = await Promise.race([
      ready.waitFor({ timeout: 240_000 }).then(() => "ready" as const),
      problem.first().waitFor({ timeout: 240_000 }).then(() => "problem" as const),
    ]).catch(() => "timeout" as const);
    if (first === "timeout") return { error: "__timeout__ ni «Cutout ready» ni un mensaje en 240 s" };
    if (first === "problem") return { error: (await problem.first().innerText()).replace(/\s+/g, " ").slice(0, 220) };
    return (await go(page, "Remove background")) ?? collect(page, 120_000);
  },
  async validate(f, [out]: Output[]): Promise<Validation> {
    const meta = await sharp(Buffer.from(out!.bytes)).metadata();
    const s = await edgeStats(out!.bytes);
    const j = await iou(out!.bytes);
    if (f.name === "person.jpg") await saveEdgeCrop(out!.bytes);
    const ok = meta.format === "png" && meta.hasAlpha === true && j >= 0.85;
    return {
      valid: ok,
      detail: `${out!.name}: ${s.width}×${s.height}, IoU con la máscara de referencia ${j.toFixed(3)}, ${(s.transparentShare * 100).toFixed(0)} % transparente, borde de ${s.border} px, banda de transición de ${s.bandWidth.toFixed(2)} px de ancho promedio`,
    };
  },
};
