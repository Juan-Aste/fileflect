// E-book family in the browser (phase 21.2c2): EPUB → HTML/TXT and Create EPUB (both run in the browser with
// fflate, fast-xml-parser and DOMPurify). EPUB → PDF reads the book in the browser but prints it with Gotenberg's
// Chromium, which is not available here: it is «no medible acá» (see docs/eval/README.md).
import { join } from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import { collect, pick, type BrowserCase, type Output } from "../browser";
import { fromRepo, SHARED, textFixture } from "../fixtures";
import type { EvalFixture, Validation } from "../lib";
import { press } from "./navegador";

const text = (b: Uint8Array) => new TextDecoder().decode(b);
const corrupt = (name: string, note: string) => fromRepo("broken", name, note, join(SHARED, "corrupt", name));

/** A valid EPUB 3 with many chapters (stored mimetype first), generated on every run. */
function bigEpub(chapters: number, paragraphs: number): Uint8Array {
  const body = (n: number) =>
    `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Capítulo ${n}</title></head><body><h1>Capítulo ${n}</h1>${Array.from({ length: paragraphs }, (_, p) => `<p>Párrafo ${p + 1} del capítulo ${n}: el veloz murciélago hindú comía feliz cardillo y kiwi.</p>`).join("")}</body></html>`;
  const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = {
    mimetype: [strToU8("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": [
      strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
      { level: 6 },
    ],
    "OEBPS/content.opf": [
      strToU8(
        `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">eval-big</dc:identifier><dc:title>Libro grande</dc:title><dc:language>es</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${Array.from({ length: chapters }, (_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine>${Array.from({ length: chapters }, (_, i) => `<itemref idref="c${i}"/>`).join("")}</spine></package>`,
      ),
      { level: 6 },
    ],
    "OEBPS/nav.xhtml": [
      strToU8(`<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${Array.from({ length: chapters }, (_, i) => `<li><a href="c${i}.xhtml">Capítulo ${i + 1}</a></li>`).join("")}</ol></nav></body></html>`),
      { level: 6 },
    ],
  };
  for (let i = 0; i < chapters; i++) files[`OEBPS/c${i}.xhtml`] = [strToU8(body(i + 1)), { level: 6 }];
  return zipSync(files);
}

export async function epubFixtures(): Promise<EvalFixture[]> {
  return [
    fromRepo("common", "book.epub", "EPUB 3 de 2 capítulos con imágenes y portada", join(SHARED, "book.epub")),
    fromRepo("rare", "book-epub2.epub", "EPUB 2 con capítulo en UTF-16 y referencias de caracteres", join(SHARED, "book-epub2.epub")),
    { kind: "large", name: "large-400-chapters.epub", note: "EPUB 3 de 400 capítulos × 120 párrafos (~4 MB sin comprimir), generado", bytes: bigEpub(400, 120), source: "generated" },
    corrupt("ebook-drm.epub", "EPUB con DRM (encryption.xml)"),
    corrupt("ebook-truncated.epub", "EPUB cortado"),
    corrupt("ebook-no-container.epub", "EPUB sin META-INF/container.xml"),
    corrupt("ebook-entities.epub", "EPUB con entidades XML maliciosas (billion laughs)"),
  ];
}

function epubCase(format: "html" | "txt"): BrowserCase {
  return {
    tool: `epub-converter → ${format}`,
    path: "/es/convertir-epub",
    async drive(page, f) {
      await pick(page, [f]);
      if (format === "txt") await page.getByText("Texto plano (.txt)", { exact: true }).click();
      return (await press(page, "Convertir libro")) ?? collect(page, 120_000);
    },
    async validate(f, [out]): Promise<Validation> {
      const body = text(out!.bytes);
      const chapters = (body.match(/Capítulo \d+/g) ?? []).length;
      const unsafe = /<script|onclick|javascript:/i.test(body);
      const big = f.name.startsWith("large");
      const ok = body.length > 100 && !unsafe && (!big || chapters >= 400);
      return { valid: ok, detail: `${out!.name}, ${body.length} caracteres${big ? `, ${chapters} menciones de «Capítulo»` : ""}${unsafe ? ", CONTIENE script" : ""}` };
    },
  };
}
export const epubCases = [epubCase("html"), epubCase("txt")];

// ---------------------------------------------------------------- Crear EPUB

export async function createEpubFixtures(): Promise<EvalFixture[]> {
  const big = `${Array.from({ length: 400 }, (_, i) => `# Capítulo ${i + 1}\n\n${Array.from({ length: 60 }, (_, p) => `Párrafo ${p + 1}: el veloz murciélago hindú comía feliz cardillo y kiwi con **negrita** y [un enlace](https://example.com).`).join("\n\n")}`).join("\n\n")}\n`;
  return [
    fromRepo("common", "document.md", "Markdown con tabla, código y un <script> (fixture del repo)", join(SHARED, "document.md")),
    fromRepo("common", "page.html", "página HTML del repo", join(SHARED, "page.html")),
    fromRepo("rare", "text.txt", "texto plano", join(SHARED, "text.txt")),
    textFixture("large", "large-400-chapters.md", "Markdown de 400 capítulos × 60 párrafos (~2,5 MB), generado", big),
    textFixture("broken", "script-only.html", "HTML que solo tiene un <script>", "<script>1</script>"),
    textFixture("broken", "empty.md", "Markdown de 0 bytes", ""),
  ];
}

export const createEpubCase: BrowserCase = {
  tool: "create-epub",
  path: "/es/crear-epub",
  async drive(page, f) {
    await pick(page, [f]);
    return (await press(page, "Crear EPUB")) ?? collect(page, 120_000);
  },
  async validate(f, [out]: Output[]): Promise<Validation> {
    const files = unzipSync(out!.bytes);
    const names = Object.keys(files);
    const stored = names[0] === "mimetype" && text(files.mimetype!) === "application/epub+zip";
    const chapters = names.filter((n) => /chapter-\d+\.xhtml$/.test(n)).length;
    const unsafe = names.some((n) => /<script|onerror|javascript:/i.test(text(files[n]!)));
    const expected = f.name.startsWith("large") ? 400 : 1;
    return {
      valid: stored && !!files["META-INF/container.xml"] && !!files["OEBPS/content.opf"] && chapters >= expected && !unsafe,
      detail: `${out!.name}: mimetype ${stored ? "primero" : "MAL"}, ${chapters} capítulos${unsafe ? ", CONTIENE script" : ""}`,
    };
  },
};
