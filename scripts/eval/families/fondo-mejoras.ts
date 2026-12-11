// Task 21.4a: diagnosis of the saw-tooth edges of Remove background and prototypes of better edges
// WITHOUT a new model. Runs the real code of src/lib/bg-remove (GrabCut at 480 px, softMask, cutAlpha;
// since 22.7 «actual» is the smooth iso-contour and «anterior» the old bilinear + sharpenAlpha) on 19 synthetic scenes with an exact soft alpha + the licensed portrait, and
// compares it with prototypes that only change the last step (from the 480 px mask to the full-size alpha).
//
//   npx vite-node --config vitest.config.ts scripts/eval/families/fondo-mejoras.ts
//   EVAL_ONLY=diagonal-cuadrado,pelo-suelto … (only those scenes; does not write the JSON)
//   EVAL_SKIP_960=1 …                       (skips the slow «GrabCut at 960 px» variant)
//
// Writes docs/eval/resultados/quitar-fondo-mejoras.json and docs/eval/capturas/quitar-fondo-mejoras-*.png.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { cutAlpha, downscale, softMask, WORK_SIDE, workSize } from "@/lib/bg-remove/cutout";
import { buildTrimap, grabCut } from "@/lib/bg-remove/grabcut";
import { trimapFromMask } from "@/lib/bg-remove/people";
import { ROOT, SHARED } from "../fixtures";
import { alphaMetrics, areaDown, bandMatting, bicubic, boxMean, bilinear, contourDistance, gaussian, guidedFilter, plane, rgbPlanes, snap, type Plane } from "../matting";
import { scenes, type Scene } from "./fondo-scenes";

const only = process.env.EVAL_ONLY?.split(",").filter(Boolean);
const skip960 = process.env.EVAL_SKIP_960 === "1";

/** The licensed portrait (public domain, NASA), scaled ×4 like the «person-1920» case of families/fondo.ts. */
async function personScene(): Promise<Scene> {
  const dir = join(SHARED, "people");
  const meta = await sharp(join(dir, "person.jpg")).metadata();
  const width = meta.width! * 4;
  const img = await sharp(join(dir, "person.jpg")).resize({ width, kernel: "lanczos3" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await sharp(join(dir, "person-mask.png")).extractChannel(0).resize(img.info.width, img.info.height, { kernel: "lanczos3" }).raw().toBuffer();
  const alpha = Float32Array.from(mask, (v) => v / 255);
  return {
    name: "person-1920",
    note: "retrato real (dominio público, NASA) ampliado ×4 a 1920 px; la referencia es la máscara binaria de 480 px ampliada con lanczos3 (aproximada: la foto ya trae el borde de 480 px)",
    width: img.info.width,
    height: img.info.height,
    rgba: new Uint8ClampedArray(img.data),
    alpha: { data: alpha, width: img.info.width, height: img.info.height },
  };
}

/** Bytes → 0–1 plane (a plain loop: `Float32Array.from` with a map function took ~100 ms at 1440×1080 and hid the cost of cutAlpha). */
function toPlane(bytes: Uint8Array, w: number, h: number, scale = 255): Plane {
  const data = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) data[i] = bytes[i]! / scale;
  return plane(w, h, data);
}

/** The production path from a binary work mask to the full-size alpha (softMask r1 → cutAlpha; since 22.7 the smooth iso-contour). */
function current(bin: Uint8Array, ww: number, wh: number, w: number, h: number): Plane {
  return toPlane(cutAlpha(softMask(bin, ww, wh, 1), ww, wh, w, h, () => 255), w, h);
}

/** The path before 22.7 (softMask r1 → bilinear → sharpenAlpha ×1.6, rounded to bytes like the old cutAlpha). */
function previous(bin: Uint8Array, ww: number, wh: number, w: number, h: number): Plane {
  const up = bilinear(toPlane(softMask(bin, ww, wh, 1), ww, wh, 1), w, h);
  for (let i = 0; i < up.data.length; i++) up.data[i] = Math.min(255, Math.max(0, Math.round((up.data[i]! - 127.5) * 1.6 + 127.5))) / 255;
  return up;
}

/** «Smooth iso-contour»: blur the binary mask (σ in work px), scale it bilinearly, then a ramp `target` full px wide. */
function isoContour(bin: Uint8Array, ww: number, wh: number, w: number, h: number, sigma = 1.5, target = 1.5): Plane {
  const up = bilinear(gaussian(toPlane(bin, ww, wh, 1), sigma), w, h);
  const k = (sigma * Math.sqrt(2 * Math.PI) * (w / ww)) / target;
  for (let i = 0; i < up.data.length; i++) up.data[i] = Math.min(1, Math.max(0, (up.data[i]! - 0.5) * k + 0.5));
  return up;
}

interface Variant {
  id: string;
  label: string;
  run: (ctx: { bin: Uint8Array; ww: number; wh: number; w: number; h: number; s: number; guide: [Float32Array, Float32Array, Float32Array] }) => Plane;
}

const variants: Variant[] = [
  { id: "actual", label: "Actual (22.7): softMask r1 → cutAlpha (gauss hasta σ 1,5 → bilineal → rampa de 1,5 px)", run: (c) => current(c.bin, c.ww, c.wh, c.w, c.h) },
  { id: "anterior", label: "Anterior a 22.7: softMask r1 → bilineal → sharpenAlpha ×1,6", run: (c) => previous(c.bin, c.ww, c.wh, c.w, c.h) },
  {
    id: "b1-sin-sharpen",
    label: "(b) softMask r1 → bilineal, sin sharpenAlpha",
    run: (c) => bilinear(toPlane(softMask(c.bin, c.ww, c.wh, 1), c.ww, c.wh), c.w, c.h),
  },
  {
    id: "b2-bicubico",
    label: "(b) softMask r1 → bicúbico → sharpenAlpha ×1,6",
    run: (c) => {
      const up = bicubic(toPlane(softMask(c.bin, c.ww, c.wh, 1), c.ww, c.wh), c.w, c.h);
      for (let i = 0; i < up.data.length; i++) up.data[i] = Math.min(1, Math.max(0, (up.data[i]! - 0.5) * 1.6 + 0.5));
      return up;
    },
  },
  { id: "b3-isocontorno", label: "(b) gauss σ 1,5 → bilineal → rampa de 1,5 px (isocontorno suave)", run: (c) => isoContour(c.bin, c.ww, c.wh, c.w, c.h) },
  {
    id: "a1-guiado",
    label: "(a) filtro guiado a resolución completa sobre el anterior a 22.7 (r = 2·escala, ε = 1e-3; α < 2 % → 0, > 98 % → 1)",
    run: (c) => snap(guidedFilter(c.guide, previous(c.bin, c.ww, c.wh, c.w, c.h), Math.ceil(2 * c.s), 1e-3)),
  },
  {
    id: "a2-guiado-iso",
    label: "(a) filtro guiado (r = 2·escala, ε = 1e-4) sobre el isocontorno",
    run: (c) => snap(guidedFilter(c.guide, isoContour(c.bin, c.ww, c.wh, c.w, c.h), Math.ceil(2 * c.s), 1e-4)),
  },
  {
    id: "c1-matting-banda",
    label: "(c) matting de color en la banda (±1,5·escala px) sobre el isocontorno",
    run: (c) => bandMatting(c.guide, isoContour(c.bin, c.ww, c.wh, c.w, c.h), 1.5 * c.s, Math.ceil(3 * c.s)),
  },
  {
    id: "c3-matting-con-guarda",
    label: "(c) matting en la banda con guarda de textura (si los colores vecinos varían mucho frente a la distancia fondo–figura, se mantiene el isocontorno)",
    run: (c) => bandMatting(c.guide, isoContour(c.bin, c.ww, c.wh, c.w, c.h), 1.5 * c.s, Math.ceil(3 * c.s), 0.08, true),
  },
  {
    id: "c2-matting-guiado",
    label: "(c)+(a) matting en la banda y filtro guiado (r = escala, ε = 1e-4)",
    run: (c) => snap(guidedFilter(c.guide, bandMatting(c.guide, isoContour(c.bin, c.ww, c.wh, c.w, c.h), 1.5 * c.s, Math.ceil(3 * c.s)), Math.ceil(c.s), 1e-4)),
  },
];

/** Bounding box of the reference (α ≥ 0.5) in work pixels, a little larger: the rectangle a person would draw. */
function rectOf(ref: Plane, ww: number, wh: number) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < ref.height; y++)
    for (let x = 0; x < ref.width; x++)
      if (ref.data[y * ref.width + x]! >= 0.5) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const s = ww / ref.width;
  const m = Math.round(Math.max(ww, wh) * 0.04);
  const rx = Math.max(1, Math.floor(x0 * s) - m);
  const ry = Math.max(1, Math.floor(y0 * s) - m);
  // One work pixel of sure background is always left on every side (GrabCut needs some background).
  return { x: rx, y: ry, width: Math.min(ww - 1, Math.ceil(x1 * s) + m) - rx, height: Math.min(wh - 1, Math.ceil(y1 * s) + m) - ry };
}

/** Binary work masks from the three sources: rectangle mode, «Personas» mode (ideal model) and an oracle. */
function sources(scene: Scene, side: number) {
  const { width: w, height: h } = scene;
  const ws = workSize(w, h, side);
  const work = downscale(scene.rgba, w, h, ws.width, ws.height);
  const out: { id: string; label: string; bin: Uint8Array; ms: number }[] = [];
  let t = performance.now();
  const rectBin = grabCut(work, ws.width, ws.height, buildTrimap(ws.width, ws.height, rectOf(scene.alpha, ws.width, ws.height)), 4);
  out.push({ id: "rect", label: "modo rectángulo (GrabCut, 4 iteraciones)", bin: rectBin, ms: performance.now() - t });
  // MediaPipe's selfie model works at 256 × 256 and its confidence is scaled to the work copy: we feed the
  // reference itself through that resolution (an ideal model), so only the pipeline is measured.
  const prob256 = bilinear(areaDown(scene.alpha, 256, 256), ws.width, ws.height);
  const prob = Uint8Array.from(prob256.data, (v) => Math.round(v * 255));
  t = performance.now();
  const peopleBin = grabCut(work, ws.width, ws.height, trimapFromMask(prob, ws.width, ws.height), 3);
  out.push({ id: "personas", label: "modo Personas (trimapa desde una máscara ideal a 256 px, GrabCut 3 iteraciones)", bin: peopleBin, ms: performance.now() - t });
  const oracle = areaDown(scene.alpha, ws.width, ws.height);
  out.push({ id: "oraculo", label: "oráculo: la referencia reducida y umbralizada (GrabCut perfecto)", bin: Uint8Array.from(oracle.data, (v) => (v >= 0.5 ? 1 : 0)), ms: 0 });
  return { ws, out };
}

const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/** Reference | before 22.7 | current | best prototype around the worst edge of the pre-22.7 cutout, ×3, over magenta. */
async function capture(scene: Scene, panels: { label: string; alpha: Plane }[], file: string) {
  const { width: w, height: h } = scene;
  const ref = scene.alpha;
  const cur = panels[1]!.alpha;
  const err = new Float32Array(w * h);
  for (let i = 0; i < err.length; i++) err[i] = Math.abs(cur.data[i]! - ref.data[i]!);
  const dist = contourDistance(ref);
  // Window with the most error along the reference edge.
  const local = boxMean(err, w, h, 40);
  let best = 0;
  for (let i = 0; i < local.length; i++) if (dist[i]! <= 1 && local[i]! > local[best]!) best = i;
  const cw = 120;
  const ch = 90;
  const left = Math.min(Math.max(0, (best % w) - cw / 2), w - cw);
  const top = Math.min(Math.max(0, Math.floor(best / w) - ch / 2), h - ch);
  const zoom = 3;
  const tiles = await Promise.all(
    panels.map(async ({ alpha }) => {
      const buf = Buffer.alloc(cw * ch * 3);
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const i = (top + y) * w + left + x;
          const a = alpha.data[i]!;
          const o = (y * cw + x) * 3;
          const bg = [255, 0, 255];
          for (let c = 0; c < 3; c++) buf[o + c] = Math.round(scene.rgba[i * 4 + c]! * a + bg[c]! * (1 - a));
        }
      return sharp(buf, { raw: { width: cw, height: ch, channels: 3 } }).resize({ width: cw * zoom, kernel: "nearest" }).png().toBuffer();
    }),
  );
  const gap = 6;
  const out = await sharp({ create: { width: panels.length * cw * zoom + (panels.length - 1) * gap, height: ch * zoom, channels: 3, background: "#ffffff" } })
    .composite(tiles.map((input, k) => ({ input, left: k * (cw * zoom + gap), top: 0 })))
    .png({ palette: true, colours: 256 })
    .toBuffer();
  const dir = join(ROOT, "docs", "eval", "capturas");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), out);
  return { file: `docs/eval/capturas/${file}`, crop: { left, top, width: cw, height: ch }, panels: panels.map((p) => p.label), bytes: out.length };
}

const CAPTURE: Record<string, string> = {
  "diagonal-cuadrado": "c2-matting-guiado",
  "pelo-suelto": "c2-matting-guiado",
  "animal-gato": "c2-matting-guiado",
  "logo-letras": "c2-matting-guiado",
  "person-1920": "c2-matting-guiado",
};

const all = [...scenes(), await personScene()].filter((s) => !only || only.includes(s.name));
const rows: Record<string, unknown>[] = [];
const captures: unknown[] = [];
for (const scene of all) {
  const { width: w, height: h } = scene;
  const refDist = contourDistance(scene.alpha);
  const guide = rgbPlanes(scene.rgba, w, h);
  const { ws, out } = sources(scene, WORK_SIDE);
  const s = w / ws.width;
  const zone = Math.ceil(2 * s);
  const refStats = { transition: round(alphaMetrics(scene.alpha, scene.alpha, refDist, zone).transition, 2) };
  const keep: Record<string, Plane> = {};
  for (const src of out) {
    for (const v of variants) {
      const t = performance.now();
      const alpha = v.run({ bin: src.bin, ww: ws.width, wh: ws.height, w, h, s, guide });
      const ms = performance.now() - t;
      const m = alphaMetrics(alpha, scene.alpha, refDist, zone);
      if (src.id === "personas") keep[v.id] = alpha;
      rows.push({
        scene: scene.name,
        source: src.id,
        variant: v.id,
        work: `${ws.width}×${ws.height}`,
        full: `${w}×${h}`,
        scale: round(s, 2),
        grabcutMs: Math.round(src.ms),
        ms: Math.round(ms),
        edgeOffsetRmsPx: round(m.edgeOffsetRms, 3),
        edgeOffsetP95Px: round(m.edgeOffsetP95, 3),
        sadK: round(m.sadK, 2),
        mse1e3: round(m.mse * 1000, 3),
        edgeMad: round(m.edgeMad, 4),
        gradErr: round(m.gradErr, 3),
        contourMeanPx: round(m.contourMean, 2),
        contourP95Px: round(m.contourP95, 2),
        transitionPx: round(m.transition, 2),
        refTransitionPx: refStats.transition,
      });
    }
    const a = rows.filter((r) => r.scene === scene.name && r.source === src.id);
    console.log(`${scene.name} ${src.id} (GrabCut ${Math.round(src.ms)} ms): ` + a.map((r) => `${r.variant} off ${r.edgeOffsetRmsPx} mad ${r.edgeMad} grad ${r.gradErr} tr ${r.transitionPx}`).join(" | "));
  }
  // Larger work copy: the pre-22.7 production path, only WORK_SIDE doubled (comparable with the 21.4a table).
  if (!skip960) {
    const big = sources(scene, WORK_SIDE * 2);
    for (const src of big.out.filter((o) => o.id !== "oraculo")) {
      const t = performance.now();
      const alpha = previous(src.bin, big.ws.width, big.ws.height, w, h);
      const ms = performance.now() - t;
      const m = alphaMetrics(alpha, scene.alpha, refDist, zone);
      rows.push({
        scene: scene.name,
        source: src.id,
        variant: "b4-trabajo-960",
        work: `${big.ws.width}×${big.ws.height}`,
        full: `${w}×${h}`,
        scale: round(w / big.ws.width, 2),
        grabcutMs: Math.round(src.ms),
        ms: Math.round(ms),
        edgeOffsetRmsPx: round(m.edgeOffsetRms, 3),
        edgeOffsetP95Px: round(m.edgeOffsetP95, 3),
        sadK: round(m.sadK, 2),
        mse1e3: round(m.mse * 1000, 3),
        edgeMad: round(m.edgeMad, 4),
        gradErr: round(m.gradErr, 3),
        contourMeanPx: round(m.contourMean, 2),
        contourP95Px: round(m.contourP95, 2),
        transitionPx: round(m.transition, 2),
        refTransitionPx: refStats.transition,
      });
      console.log(`${scene.name} ${src.id} 960 px (GrabCut ${Math.round(src.ms)} ms): mad ${round(m.edgeMad, 4)} grad ${round(m.gradErr, 3)} p95 ${round(m.contourP95, 2)}`);
    }
  }
  const best = CAPTURE[scene.name];
  if (best)
    captures.push({
      scene: scene.name,
      ...(await capture(
        scene,
        [
          { label: "referencia", alpha: scene.alpha },
          { label: "anterior a 22.7 (modo Personas)", alpha: keep.anterior! },
          { label: "actual 22.7 (modo Personas)", alpha: keep.actual! },
          { label: `${best}`, alpha: keep[best]! },
        ],
        `quitar-fondo-mejoras-${scene.name}.png`,
      )),
    });
}

// Scale sweep: the flat diagonal square reduced to 480, 720, 960 and 1440 px wide, oracle mask (no GrabCut
// errors), so the only thing that changes is how much the 480 px mask is enlarged.
const sweep: Record<string, unknown>[] = [];
const diag = all.find((s) => s.name === "diagonal-cuadrado");
if (diag)
  for (const fw of [480, 720, 960, 1440]) {
    const fh = Math.round((diag.height * fw) / diag.width);
    const rgba = fw === diag.width ? diag.rgba : downscale(diag.rgba, diag.width, diag.height, fw, fh);
    const ref = fw === diag.width ? diag.alpha : areaDown(diag.alpha, fw, fh);
    const ws = workSize(fw, fh);
    const bin = Uint8Array.from(areaDown(ref, ws.width, ws.height).data, (v) => (v >= 0.5 ? 1 : 0));
    const s = fw / ws.width;
    const refDist = contourDistance(ref);
    for (const v of variants.filter((x) => ["actual", "anterior", "b3-isocontorno", "c1-matting-banda"].includes(x.id))) {
      const m = alphaMetrics(v.run({ bin, ww: ws.width, wh: ws.height, w: fw, h: fh, s, guide: rgbPlanes(rgba, fw, fh) }), ref, refDist, Math.ceil(2 * s));
      sweep.push({ full: `${fw}×${fh}`, scale: round(s, 2), variant: v.id, edgeOffsetRmsPx: round(m.edgeOffsetRms, 3), edgeOffsetP95Px: round(m.edgeOffsetP95, 3), edgeMad: round(m.edgeMad, 4), gradErr: round(m.gradErr, 3), transitionPx: round(m.transition, 2) });
    }
  }
console.table(sweep);

// Means per source × variant, over all scenes.
const groups = new Map<string, Record<string, unknown>[]>();
for (const r of rows) {
  const k = `${r.source}|${r.variant}`;
  groups.set(k, [...(groups.get(k) ?? []), r]);
}
const metrics = ["edgeOffsetRmsPx", "edgeOffsetP95Px", "sadK", "mse1e3", "edgeMad", "gradErr", "contourMeanPx", "contourP95Px", "transitionPx", "ms", "grabcutMs"] as const;
const summary = [...groups].map(([k, rs]) => {
  const [source, variant] = k.split("|");
  const mean = Object.fromEntries(metrics.map((m) => [m, round(rs.reduce((a, r) => a + (r[m] as number), 0) / rs.length, 4)]));
  return { source, variant, scenes: rs.length, ...mean };
});
console.table(summary);

if (!only) {
  const file = join(ROOT, "docs", "eval", "resultados", "quitar-fondo-mejoras.json");
  writeFileSync(
    file,
    JSON.stringify(
      {
        task: "21.4a (actualizado en 22.7: «actual» es el cutAlpha nuevo, «anterior» el de antes)",
        command: "npx vite-node --config vitest.config.ts scripts/eval/families/fondo-mejoras.ts",
        generatedAt: new Date().toISOString(),
        metrics: {
          edgeOffsetRmsPx: "error cuadrático medio de la posición sub-píxel del borde (cruces de 0,5 por filas y columnas) contra la referencia: mide la amplitud de los dientes de sierra",
          edgeOffsetP95Px: "percentil 95 del valor absoluto de ese desplazamiento",
          sadK: "suma de |α − α_ref| en miles (toda la imagen, α en 0–1)",
          mse1e3: "error cuadrático medio × 1000 (toda la imagen)",
          edgeMad: "error absoluto medio de α en la zona de borde (≤ 2·escala px del contorno 0,5 de la referencia)",
          gradErr: "error de gradiente (Rhemann 2009, derivada gaussiana σ 1,4) por píxel de la zona de borde × 1000",
          contourMeanPx: "distancia media (px de la imagen completa) del contorno 0,5 obtenido al de la referencia",
          contourP95Px: "percentil 95 de esa distancia: los dientes de sierra la hacen crecer",
          transitionPx: "píxeles semitransparentes por píxel de borde (misma definición que edgeStats de families/fondo.ts)",
          ms: "tiempo del paso de máscara de trabajo → alfa completo, Node 22, un hilo",
          grabcutMs: "tiempo de GrabCut a ese tamaño de trabajo",
        },
        sources: { rect: "modo rectángulo", personas: "modo Personas con máscara ideal a 256 px", oraculo: "referencia reducida y umbralizada" },
        variants: Object.fromEntries([...variants.map((v) => [v.id, v.label]), ["b4-trabajo-960", "(b) el camino anterior a 22.7 con WORK_SIDE = 960"]]),
        scenes: all.map((s) => ({ name: s.name, note: s.note, size: `${s.width}×${s.height}` })),
        summary,
        scaleSweep: sweep,
        captures,
        rows,
      },
      null,
      1,
    ),
  );
  console.log(`→ ${file}`);
}
