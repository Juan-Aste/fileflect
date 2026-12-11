// Browser families (phase 21.2c, part 1): image conversion/compression/resizing (WASM codecs @jsquash and
// HEIC), 7Z/RAR extraction (libarchive WASM) and DXF → PNG (canvas). Each case drives the real page.
// Reference decoders: sharp (libvips) for images and the repo's own committed originals for archives.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { collect, pick, type BrowserCase, type Driven } from "../browser";
import { SHARED, fromRepo } from "../fixtures";
import type { EvalFixture, Validation } from "../lib";

const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));
const ext = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();
const decodable = async (bytes: Uint8Array) => {
  try {
    const m = await sharp(Buffer.from(bytes)).metadata();
    await sharp(Buffer.from(bytes)).stats(); // decodes every pixel
    return m;
  } catch {
    return undefined;
  }
};

// ---------------------------------------------------------------- imágenes

export async function imageBrowserFixtures(): Promise<EvalFixture[]> {
  const noise = Buffer.alloc(4000 * 3000 * 3);
  for (let j = 0; j < noise.length; j++) noise[j] = (j * 31 + ((j >> 3) % 251)) & 255;
  const big = await sharp(noise, { raw: { width: 4000, height: 3000, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
  return [
    fromRepo("common", "photo.jpg", "foto JPG 1000×750", join(SHARED, "photo.jpg")),
    fromRepo("common", "image.png", "PNG 160×120", join(SHARED, "image.png")),
    fromRepo("common", "image.webp", "WEBP 160×120", join(SHARED, "image.webp")),
    { kind: "large", name: "large-12mp.jpg", note: "JPG de 4000×3000 con ruido (~10 MB)", bytes: new Uint8Array(big), source: "generated" },
    fromRepo("rare", "photo-alpha.png", "PNG con transparencia", join(SHARED, "photo-alpha.png")),
    fromRepo("rare", "image.avif", "AVIF 160×120", join(SHARED, "image.avif")),
    fromRepo("rare", "photo.heic", "HEIC de iPhone 120×80", join(SHARED, "photo.heic")),
    corrupt("truncated.jpg", "JPG cortado"),
    corrupt("truncated.png", "PNG cortado"),
    corrupt("garbage.png", "bytes al azar con extensión .png"),
    corrupt("text-as.jpg", "texto con extensión .jpg"),
    corrupt("empty.png", "PNG de 0 bytes"),
  ];
}

type Page = Parameters<BrowserCase["drive"]>[0];

/** Presses a button; when the page shows no button (e.g. «El archivo está vacío») returns what it shows instead. */
export async function press(page: Page, name: string): Promise<Driven | undefined> {
  const button = page.getByRole("button", { name, exact: true });
  try {
    await button.waitFor({ timeout: 5000 });
  } catch {
    const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    return { error: `la página no ofrece el botón «${name}»: ${text.slice(0, 120)}` };
  }
  await button.click();
  return undefined;
}

function compressCase(): BrowserCase {
  return {
    tool: "compress-image",
    path: "/es/comprimir-imagen",
    applies: (f) => !["image.avif", "photo.heic"].includes(f.name),
    async drive(page, f) {
      await pick(page, [f]);
      return (await press(page, "Comprimir imágenes")) ?? collect(page, 120_000);
    },
    async validate(f, [out]) {
      const before = await decodable(f.bytes);
      const after = await decodable(out!.bytes);
      if (!after) return { valid: false, detail: "la salida no se puede decodificar con sharp" };
      const same = before && before.width === after.width && before.height === after.height;
      const saved = Math.round((1 - out!.bytes.length / f.bytes.length) * 100);
      return { valid: !!same, detail: `${after.width}×${after.height} ${after.format}, ${saved >= 0 ? `${saved}% menos` : `${-saved}% MÁS pesado`} (${f.bytes.length} → ${out!.bytes.length} B)` };
    },
  };
}

function resizeCase(): BrowserCase {
  return {
    tool: "resize-image",
    path: "/es/redimensionar-imagen",
    applies: (f) => !["image.avif", "photo.heic"].includes(f.name),
    async drive(page, f) {
      await pick(page, [f]);
      const width = page.getByRole("textbox", { name: "Ancho (px)" });
      try {
        await width.waitFor({ timeout: 5000 });
      } catch {
        return { error: `la página no muestra el campo de ancho: ${(await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 120)}` };
      }
      await width.fill("400");
      return (await press(page, "Redimensionar imágenes")) ?? collect(page, 120_000);
    },
    async validate(f, [out]) {
      const before = await decodable(f.bytes);
      const after = await decodable(out!.bytes);
      if (!after || !before) return { valid: false, detail: "no se puede decodificar" };
      // The tool never enlarges: an image narrower than 400 px comes back with its own size.
      const targetW = Math.min(400, before.width!);
      const expectedH = Math.round((targetW * before.height!) / before.width!);
      const ok = after.width === targetW && Math.abs(after.height! - expectedH) <= 1;
      return { valid: ok, detail: `${before.width}×${before.height} → ${after.width}×${after.height} (esperado ${targetW}×${expectedH}${before.width! < 400 ? ", no amplía imágenes más chicas" : ""}), ${out!.bytes.length} B` };
    },
  };
}

/** The home-page converter: one image to the given format. */
function convertCase(to: string, only?: (f: EvalFixture) => boolean): BrowserCase {
  return {
    tool: `convert-image→${to}`,
    path: "/es",
    applies: (f) => ext(f.name) !== to && (only ? only(f) : true),
    async drive(page, f) {
      await pick(page, [f]);
      const row = page.locator("section li").first();
      await row.waitFor();
      await page.waitForFunction(() => !document.body.innerText.includes("Detectando"), null, { timeout: 20_000 });
      const radio = page.locator(`input[name="target"][value="${to}"]`);
      if (!(await radio.count())) {
        const alert = page.locator("main [role=alert]:not(:empty)");
        const note = (await alert.count()) ? (await alert.first().innerText()).trim() : (await row.innerText()).replace(/\s+/g, " ").slice(0, 120);
        return { error: `${to} no se ofrece para este archivo: ${note}` };
      }
      await radio.check({ force: true });
      await page.getByRole("button", { name: "Convertir", exact: true }).click();
      // The row shows either a download link or an error text.
      const link = row.locator("a[download]");
      const err = row.locator(".text-danger");
      const deadline = Date.now() + 120_000;
      while (Date.now() < deadline) {
        if (await link.count()) {
          await page.waitForTimeout(200);
          const name = (await link.first().getAttribute("download")) ?? "out";
          const base64 = await link.first().evaluate(async (a: HTMLAnchorElement) => {
            const bytes = new Uint8Array(await (await fetch(a.href)).arrayBuffer());
            let s = "";
            for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return btoa(s);
          });
          return { outputs: [{ name, bytes: new Uint8Array(Buffer.from(base64, "base64")) }] } as Driven;
        }
        if (await err.count()) return { error: (await err.first().innerText()).trim() };
        await page.waitForTimeout(150);
      }
      return { error: "__timeout__ sin resultado ni mensaje en 120 s" };
    },
    async validate(f, [out]) {
      const after = await decodable(out!.bytes);
      if (!after) return { valid: false, detail: "la salida no se puede decodificar con sharp" };
      const before = ext(f.name) === "heic" ? undefined : await decodable(f.bytes);
      const formatOk = after.format === (to === "jpg" ? "jpeg" : to === "avif" ? "heif" : to);
      const sizeOk = !before || (before.width === after.width && before.height === after.height);
      return { valid: formatOk && sizeOk, detail: `${after.width}×${after.height} ${after.format}${after.hasAlpha ? " con alfa" : ""}, ${out!.bytes.length} B (entrada ${f.bytes.length} B)` };
    },
  };
}

export const imageBrowserGroup = {
  cases: [compressCase(), resizeCase(), convertCase("webp"), convertCase("png"), convertCase("jpg"), convertCase("avif", (f) => f.kind !== "large")],
  fixtures: imageBrowserFixtures,
};

// ---------------------------------------------------------------- comprimidos 7Z / RAR

const original = (name: string) => readFileSync(join(SHARED, name));

export async function archiveBrowserFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "archive.7z", "7z con imágenes, PDF, texto y nombres con acentos/chino", join(SHARED, "archive.7z")),
    fromRepo("common", "archive-rar4.rar", "RAR4", join(SHARED, "archive-rar4.rar")),
    fromRepo("rare", "archive-rar5.rar", "RAR5", join(SHARED, "archive-rar5.rar")),
    fromRepo("rare", "archive-rar5-unicode.rar", "RAR5 con nombres Unicode", join(SHARED, "archive-rar5-unicode.rar")),
    corrupt("truncated.7z", "7z cortado"),
    corrupt("truncated.rar", "RAR cortado"),
    corrupt("encrypted.7z", "7z con contraseña"),
    corrupt("encrypted-header.7z", "7z con contraseña y nombres cifrados"),
    corrupt("encrypted.rar", "RAR con contraseña"),
  ];
}

export const archiveBrowserCase: BrowserCase = {
  tool: "extract-archive (7z/rar)",
  path: "/es/extraer-zip",
  applies: (f) => /\.(7z|rar)$/.test(f.name),
  async drive(page, f) {
    await pick(page, [f]);
    await page.waitForFunction(() => !document.body.innerText.includes("Detectando"), null, { timeout: 15_000 });
    await page.getByRole("button", { name: "Extraer archivos", exact: true }).click();
    return collect(page, 60_000);
  },
  async validate(f, outputs) {
    const names = outputs.map((o) => o.name);
    const known: Record<string, string> = { "image.png": "image.png", "document-1page.pdf": "document-1page.pdf" };
    const checks: string[] = [];
    let ok = outputs.length > 0 && outputs.every((o) => o.bytes.length > 0 || /\.(txt|md)$/.test(o.name));
    for (const [base, fixture] of Object.entries(known)) {
      const hit = outputs.find((o) => o.name.endsWith(base));
      if (hit) {
        const same = Buffer.from(hit.bytes).equals(original(fixture));
        checks.push(`${base} ${same ? "idéntico" : "DISTINTO"}`);
        ok &&= same;
      }
    }
    return { valid: ok, detail: `${outputs.length} archivos extraídos${checks.length ? ` (${checks.join(", ")})` : ""}; p. ej. ${names.slice(0, 3).join(", ")}` };
  },
};

// ---------------------------------------------------------------- DXF → PNG (canvas)

function bigDxf(lines: number): Uint8Array {
  const parts = ["0\nSECTION\n2\nENTITIES"];
  for (let i = 0; i < lines; i++) parts.push(`0\nLINE\n8\n0\n10\n${i % 500}\n20\n${Math.floor(i / 500)}\n30\n0\n11\n${(i % 500) + 0.8}\n21\n${Math.floor(i / 500) + 0.8}\n31\n0`);
  parts.push("0\nENDSEC\n0\nEOF\n");
  return new TextEncoder().encode(parts.join("\n"));
}

export async function dxfBrowserFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "plan.dxf", "plano con líneas, círculo, texto y SOLID", join(SHARED, "plan.dxf")),
    { kind: "large", name: "large-20000-lines.dxf", note: "20.000 líneas (el banco de Node falló con esto en DXF → PDF)", bytes: bigDxf(20_000), source: "generated" },
    fromRepo("rare", "hidden.dxf", "capas ocultas", join(SHARED, "corrupt", "hidden.dxf")),
    corrupt("truncated.dxf", "DXF cortado"),
    corrupt("binary.dxf", "DXF binario"),
    corrupt("not-a-dxf.dxf", "texto que no es DXF"),
  ];
}

export const dxfPngCase: BrowserCase = {
  tool: "dxf-to-png",
  path: "/en/dxf-converter",
  async drive(page, f) {
    await pick(page, [f]);
    await page.waitForFunction(() => !document.body.innerText.includes("Detectando"), null, { timeout: 15_000 });
    await page.getByText("PNG (image)", { exact: true }).click();
    await page.getByText("4,000 px", { exact: true }).click();
    await page.getByRole("button", { name: "Convert drawing", exact: true }).click();
    return collect(page, 90_000);
  },
  async validate(_f, [out]) {
    const { data, info } = await sharp(Buffer.from(out!.bytes)).raw().toBuffer({ resolveWithObject: true }).catch(() => ({ data: undefined, info: undefined }));
    if (!data || !info) return { valid: false, detail: "la salida no es un PNG legible" };
    let dark = 0;
    for (let i = 0; i < data.length; i += info.channels) if (data[i]! < 128 && data[i + 1]! < 128 && data[i + 2]! < 128) dark++;
    const widthOk = info.width === 4000;
    return { valid: widthOk && dark > 100, detail: `${info.width}×${info.height}, ${dark} píxeles oscuros (dibujo ${dark > 100 ? "presente" : "VACÍO"})` };
  },
};

export type { Validation };
