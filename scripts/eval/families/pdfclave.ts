// Protect PDF and Unlock PDF (phase 22.16). Runs the real engine (`protectPdf` / `unlockPdf`, src/lib/pdf/password.ts)
// with qpdf compiled to WASM, loaded the same way as in password.test.ts, on small PDFs and on generated 100 MB and
// ~195 MB ones (the limit of both tools is 200 MB, PDF_PASSWORD_MAX_BYTES). The independent validators are pdf.js
// (needs the password, same pages) and the native qpdf CLI of the machine (`--show-encryption`, `--check`). Inputs to
// Unlock are encrypted with the native qpdf in several ways (AES-256, AES-128, RC4, permissions only).
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { protectPdf, unlockPdf, type Qpdf, type QpdfFactory } from "@/lib/pdf/password";
import { fromRepo, pdfFixtures, SHARED } from "../fixtures";
import type { Case, EvalFixture, FixtureKind, Validation } from "../lib";

const PASSWORD = "clave-eval-123";
const OWNER = "dueno-eval-456";
const nodeRequire = createRequire(import.meta.url);
const qpdfJs = nodeRequire.resolve("@neslinesli93/qpdf-wasm");
const load: QpdfFactory = async () => {
  const create = nodeRequire(qpdfJs) as (options: object) => Promise<Qpdf>;
  return create({ locateFile: () => join(dirname(qpdfJs), "qpdf.wasm"), print: () => {}, printErr: () => {} });
};
const all = { print: true, copy: true, modify: true };

/** Native qpdf on a temp copy (the independent check). Returns its stdout; throws on a non-zero exit (except 3 = warnings). */
function native(bytes: Uint8Array, args: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "eval-qpdf-"));
  try {
    const file = join(dir, "in.pdf");
    writeFileSync(file, bytes);
    try {
      return execFileSync("qpdf", [...args, file], { encoding: "utf8", maxBuffer: 1 << 26 });
    } catch (error) {
      const e = error as { status?: number; stdout?: string };
      if (e.status === 3) return e.stdout ?? "";
      throw error;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Encrypts with the native qpdf to build the inputs of Unlock (never with the code under test). */
function encryptNative(bytes: Uint8Array, user: string, owner: string, extra: string[]): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), "eval-qpdf-"));
  try {
    writeFileSync(join(dir, "in.pdf"), bytes);
    execFileSync("qpdf", ["--allow-weak-crypto", "--encrypt", `--user-password=${user}`, `--owner-password=${owner}`, ...extra, "--", join(dir, "in.pdf"), join(dir, "out.pdf")], { maxBuffer: 1 << 26 });
    return new Uint8Array(readFileSync(join(dir, "out.pdf")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function open(bytes: Uint8Array, password?: string) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), password, verbosity: 0 });
  const doc = await task.promise;
  return Object.assign(doc, { close: () => task.destroy() });
}

/** Whether pdf.js refuses to open the file without a password (PasswordException). */
async function needsPassword(bytes: Uint8Array): Promise<boolean> {
  try {
    const doc = await open(bytes);
    await doc.close();
    return false;
  } catch (error) {
    return (error as { name?: string }).name === "PasswordException";
  }
}

/** A PDF of `mb` MB of incompressible image data (many 5 MB gray images, one per page) and a line of text on page 1. */
async function bigPdf(mb: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const side = 2236; // 2236 × 2236 gray 8-bit ≈ 5 MB
  const pages = Math.round(mb / 5);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([595, 842]);
    if (i === 0) page.drawText("Fileflect eval big pdf", { x: 40, y: 800, size: 12, font });
    const image = doc.context.stream(randomBytes(side * side), {
      Type: "XObject",
      Subtype: "Image",
      Width: side,
      Height: side,
      ColorSpace: "DeviceGray",
      BitsPerComponent: 8,
    });
    const ref = doc.context.register(image);
    page.node.newXObject("Im0", ref);
  }
  return doc.save({ useObjectStreams: false });
}

const meta = (bytes: Uint8Array) => `${(bytes.length / 1048576).toFixed(1)} MB`;

export async function pdfKeyFixtures(): Promise<EvalFixture[]> {
  const base = await pdfFixtures();
  const pick = (name: string) => base.find((f) => f.name === name)!;
  const document = fromRepo("common", "document.pdf", "3 páginas de texto simple, sin cifrar", join(SHARED, "document.pdf"));
  const big100 = await bigPdf(100);
  const big195 = await bigPdf(195);
  const encrypted = (name: string, note: string, plain: Uint8Array, user: string, owner: string, extra: string[]): EvalFixture => ({
    kind: "rare",
    name,
    note,
    bytes: encryptNative(plain, user, owner, extra),
    source: "generated",
  });
  const list: EvalFixture[] = [
    document,
    pick("large-12-photos.pdf"),
    { kind: "large", name: "big-100mb.pdf", note: `PDF sin cifrar de ${meta(big100)}, 20 páginas con datos incomprimibles`, bytes: big100, source: "generated" },
    { kind: "large", name: "big-195mb.pdf", note: `PDF sin cifrar de ${meta(big195)} (el límite de las dos herramientas es 200 MB)`, bytes: big195, source: "generated" },
    fromRepo("rare", "scan.pdf", "una página que es solo una imagen, sin cifrar", join(SHARED, "scan.pdf")),
    ...base.filter((f) => f.kind === "broken"),
    encrypted("locked-aes256.pdf", "document.pdf cifrado con AES-256 y contraseña de apertura (qpdf nativo)", document.bytes, PASSWORD, OWNER, ["--bits=256"]),
    encrypted("locked-aes128.pdf", "cifrado AES-128", document.bytes, PASSWORD, OWNER, ["--bits=128", "--use-aes=y"]),
    encrypted("locked-rc4-40.pdf", "cifrado RC4 de 40 bits (el viejo)", document.bytes, PASSWORD, OWNER, ["--bits=40"]),
    encrypted("locked-permissions-only.pdf", "solo permisos: abre sin clave; se desbloquea con la clave de propietario", document.bytes, "", PASSWORD, ["--bits=256", "--print=none", "--modify=none", "--extract=n"]),
    encrypted("locked-wrong-password.pdf", "cifrado AES-256; el caso prueba una clave equivocada (debe fallar con pdfWrongPassword)", document.bytes, "otra-clave", OWNER, ["--bits=256"]),
    { ...encrypted("locked-big-100mb.pdf", "el PDF de 100 MB cifrado con AES-256", big100, PASSWORD, OWNER, ["--bits=256"]), kind: "large" as FixtureKind },
    { ...encrypted("locked-big-195mb.pdf", "el PDF de ~195 MB cifrado con AES-256", big195, PASSWORD, OWNER, ["--bits=256"]), kind: "large" as FixtureKind },
    ...(await pdfFixtures()).filter((f) => f.kind === "broken").map((f) => ({ ...f, name: `locked-${f.name}`, note: `${f.note} (para Desbloquear)` })),
  ];
  return list.filter((f, i) => list.findIndex((g) => g.name === f.name) === i);
}

const isLocked = (f: EvalFixture) => f.name.startsWith("locked-");
const pagesOf = async (bytes: Uint8Array, password?: string) => {
  const doc = await open(bytes, password);
  try {
    return doc.numPages;
  } finally {
    await doc.close();
  }
};

export const pdfKeyCases: Case[] = [
  {
    tool: "protect-pdf",
    applies: (f) => !isLocked(f),
    async run(fixture) {
      const output = await protectPdf(fixture.bytes, PASSWORD, all, load);
      return {
        output,
        async validate(): Promise<Validation> {
          const pagesIn = await pagesOf(fixture.bytes);
          const asks = await needsPassword(output);
          const pagesOut = await pagesOf(output, PASSWORD);
          const info = native(output, [`--password=${PASSWORD}`, "--show-encryption"]);
          const aes256 = /R = 6/.test(info) && /AESv3/.test(info);
          const check = native(output, [`--password=${PASSWORD}`, "--check"]);
          const ok = /No syntax or stream encoding errors found/.test(check);
          const ratio = Math.round((output.length / fixture.bytes.length) * 100);
          return {
            valid: asks && pagesOut === pagesIn && aes256 && ok,
            detail: `pdf.js pide clave: ${asks ? "sí" : "NO"}; ${pagesOut}/${pagesIn} págs. con la clave; qpdf nativo: ${aes256 ? "AES-256 (R=6)" : "NO es AES-256"}, ${ok ? "sin errores" : "con errores"}; tamaño ${ratio} % del original`,
          };
        },
      };
    },
  },
  {
    tool: "unlock-pdf",
    applies: isLocked,
    async run(fixture) {
      const wrong = fixture.name === "locked-wrong-password.pdf";
      const password = fixture.name === "locked-permissions-only.pdf" ? PASSWORD : wrong ? "esta-no-es" : PASSWORD;
      const output = await unlockPdf(fixture.bytes, password, load);
      return {
        output,
        async validate(): Promise<Validation> {
          const stillAsks = await needsPassword(output);
          const pagesOut = await pagesOf(output);
          const info = native(output, ["--show-encryption"]);
          const plain = /File is not encrypted/.test(info);
          const check = native(output, ["--check"]);
          const ok = /No syntax or stream encoding errors found/.test(check);
          return {
            valid: !stillAsks && plain && ok && pagesOut > 0,
            detail: `${pagesOut} págs.; ya no pide clave: ${stillAsks ? "NO" : "sí"}; qpdf nativo: ${plain ? "sin cifrado" : "SIGUE cifrado"}, ${ok ? "sin errores" : "con errores"}`,
          };
        },
      };
    },
  },
  {
    // Unlocking a PDF that isn't locked must say so (pdfNotProtected), not return a copy.
    tool: "unlock-pdf",
    applies: (f) => f.name === "document.pdf",
    async run(fixture) {
      const output = await unlockPdf(fixture.bytes, PASSWORD, load);
      return { output, validate: async () => ({ valid: false, detail: "devolvió un archivo en vez de avisar que no está protegido" }) };
    },
  },
];
