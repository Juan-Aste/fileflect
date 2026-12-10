"use client";

// Page rendering with pdf.js. Parsing runs in pdf.js's own Web Worker; the
// legacy build supports older browsers (common on budget Android phones).
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ConversionError } from "@/lib/convert-error";

type Pdfjs = typeof import("pdfjs-dist");
let pdfjs: Promise<{ lib: Pdfjs; worker: InstanceType<Pdfjs["PDFWorker"]>; failed: Promise<never> }> | null = null;

/**
 * pdf.js reads text with `for await` over a ReadableStream, which Safari
 * (WebKit) can't iterate: getTextContent() failed there with "undefined is
 * not a function". Same behavior as the standard iterator.
 */
export function polyfillReadableStreamIterator() {
  if (typeof ReadableStream === "undefined") return;
  const proto = ReadableStream.prototype as ReadableStream & { [Symbol.asyncIterator]?: unknown };
  if (Symbol.asyncIterator in proto) return;
  Object.defineProperty(proto, Symbol.asyncIterator, {
    configurable: true,
    writable: true,
    value: async function* (this: ReadableStream) {
      const reader = this.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return;
          yield value;
        }
      } finally {
        reader.releaseLock();
      }
    },
  });
}

function loadPdfjs() {
  polyfillReadableStreamIterator();
  pdfjs ??= import("pdfjs-dist/legacy/build/pdf.min.mjs").then((mod) => {
    const lib = mod as unknown as Pdfjs;
    const port = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    // A worker whose code can't load (connection lost after the page loaded)
    // would leave pdf.js waiting forever and report an uncaught error: fail
    // the open instead, and start a new worker next time.
    const failed = new Promise<never>((_, reject) =>
      port.addEventListener(
        "error",
        (event) => {
          event.preventDefault();
          pdfjs = null;
          port.terminate();
          reject(new Error(`NetworkError: the pdf.js worker failed to load (${event.message || "no details"})`));
        },
        { once: true },
      ),
    );
    failed.catch(() => {});
    // One worker for every document, passed explicitly: pdf.js then never
    // destroys it with a document. (With GlobalWorkerOptions.workerPort, the
    // first `loadingTask.destroy()` tore the shared worker down and a PDF
    // opened at the same time in a batch failed.)
    // (The bundled types say `port` must be null; a Worker is what pdf.js expects.)
    return { lib, worker: new lib.PDFWorker({ port: port as never }), failed };
  }).catch((error: unknown) => {
    pdfjs = null; // pdf.js itself didn't load (offline): try again next time
    throw error;
  });
  return pdfjs;
}

/** Opens a PDF; one with an open password fails with `pdfPasswordRequired` (B-18). */
export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  const { lib, worker, failed } = await loadPdfjs();
  try {
    return await Promise.race([lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), worker }).promise, failed]);
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw new ConversionError("pdfPasswordRequired");
    throw error;
  }
}

/**
 * Whether the PDF needs an open password. pdf.js tries the empty password
 * itself, so a file with only permissions (bank statements, forms) opens.
 */
export async function pdfNeedsPassword(file: Blob): Promise<boolean> {
  try {
    const doc = await openPdf(file);
    await doc.loadingTask.destroy();
    return false;
  } catch (error) {
    return error instanceof ConversionError && error.code === "pdfPasswordRequired";
  }
}

/**
 * Renders a page (0-based) to a canvas. `scale` 1 = 72 DPI; the result is
 * capped at `maxSide` pixels to stay within the device's canvas limits.
 */
export async function renderPage(
  doc: PDFDocumentProxy,
  index: number,
  {
    scale = 1,
    maxSide = 8000,
    background = "#ffffff",
  }: { scale?: number; maxSide?: number; background?: string } = {},
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const fit = Math.min(scale, maxSide / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale: fit });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  await page.render({ canvas, viewport, background }).promise;
  page.cleanup();
  return canvas;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Canvas export failed")),
      type,
      quality,
    ),
  );
}

/** Small JPEG thumbnail URL of a page (caller revokes it). */
export async function pageThumbnail(
  doc: PDFDocumentProxy,
  index: number,
  width = 180,
): Promise<string> {
  const page = await doc.getPage(index + 1);
  const scale = width / page.getViewport({ scale: 1 }).width;
  const canvas = await renderPage(doc, index, { scale, maxSide: width * 3 });
  return URL.createObjectURL(await canvasToBlob(canvas, "image/jpeg", 0.7));
}
