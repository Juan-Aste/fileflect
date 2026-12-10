// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConversionError } from "@/lib/convert-error";

const inspectPdfFile = vi.fn();
const unlockPdfFile = vi.fn();
const pdfNeedsPassword = vi.fn();
vi.mock("@/lib/pdf/client", () => ({ inspectPdfFile, unlockPdfFile }));
vi.mock("@/lib/pdf/render", () => ({ pdfNeedsPassword }));
vi.mock("@/lib/detect", () => ({ detectFileFormat: async () => "pdf" }));

const { inspectSinglePdf, unlockedPdf, useSinglePdf } = await import("./useSinglePdf");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pdf = (name = "doc.pdf", text = "%PDF-1.7") => new File([text], name, { type: "application/pdf" });

describe("inspectSinglePdf", () => {
  it("counts the pages of a plain PDF without asking pdf.js", async () => {
    const needs = vi.fn();
    expect(await inspectSinglePdf(pdf(), async () => ({ pages: 3, encrypted: false }), needs)).toEqual({ status: "ready", pages: 3 });
    expect(needs).not.toHaveBeenCalled();
  });

  it("opens a PDF with only permissions (empty open password)", async () => {
    expect(await inspectSinglePdf(pdf(), async () => ({ pages: 2, encrypted: true }), async () => false)).toEqual({ status: "ready", pages: 2 });
  });

  it("marks a PDF with an open password as locked", async () => {
    expect(await inspectSinglePdf(pdf(), async () => ({ pages: 2, encrypted: true }), async () => true)).toEqual({ status: "locked" });
  });

  it("asks pdf.js about an encrypted file pdf-lib can't read: locked or broken", async () => {
    const unreadable = async () => ({ pages: null, encrypted: true });
    expect(await inspectSinglePdf(pdf(), unreadable, async () => true)).toEqual({ status: "locked" });
    expect(await inspectSinglePdf(pdf(), unreadable, async () => false)).toEqual({ status: "broken" });
  });

  it("calls an unreadable, unencrypted file broken without loading pdf.js", async () => {
    const needs = vi.fn();
    expect(await inspectSinglePdf(pdf(), async () => ({ pages: null, encrypted: false }), needs)).toEqual({ status: "broken" });
    expect(await inspectSinglePdf(pdf(), async () => Promise.reject(new Error("worker")), needs)).toEqual({ status: "broken" });
    expect(needs).not.toHaveBeenCalled();
  });
});

describe("unlockedPdf", () => {
  it("keeps the name and passes the password only to the unlock call", async () => {
    const unlock = vi.fn(async () => new Blob(["%PDF-plain"]));
    const out = await unlockedPdf(pdf("report.pdf"), "s3cret", unlock);
    expect(out.name).toBe("report.pdf");
    expect(out.type).toBe("application/pdf");
    expect(out.size).toBe("%PDF-plain".length);
    expect(unlock).toHaveBeenCalledWith(expect.any(File), "s3cret");
  });
});

describe("useSinglePdf", () => {
  let root: Root;
  let state: ReturnType<typeof useSinglePdf>;
  const Probe = () => {
    state = useSinglePdf();
    return null;
  };
  const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

  beforeEach(async () => {
    for (const m of [inspectPdfFile, unlockPdfFile, pdfNeedsPassword]) m.mockReset();
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(createElement(Probe)));
  });
  afterEach(() => act(() => root.unmount()));

  it("gives the file and page count of a plain PDF", async () => {
    inspectPdfFile.mockResolvedValue({ pages: 4, encrypted: false });
    const file = pdf();
    await act(async () => state.pick([file]));
    await settle();
    expect(state.file).toBe(file);
    expect(state).toMatchObject({ pages: 4, locked: false, broken: false });
  });

  it("hides a locked PDF until the password opens it, then swaps in the decrypted copy", async () => {
    const locked = pdf("secret.pdf", "%PDF-locked");
    inspectPdfFile.mockImplementation(async (f: File) =>
      f.size === "%PDF-locked".length ? { pages: 1, encrypted: true } : { pages: 2, encrypted: false },
    );
    pdfNeedsPassword.mockResolvedValue(true);
    await act(async () => state.pick([locked]));
    await settle();
    expect(state).toMatchObject({ file: null, pages: null, locked: true, broken: false });
    expect(unlockPdfFile).not.toHaveBeenCalled(); // qpdf only once a password is given

    unlockPdfFile.mockRejectedValueOnce(new ConversionError("pdfWrongPassword"));
    let error: unknown;
    await act(async () => {
      await state.unlock("wrong").catch((e: unknown) => (error = e));
    });
    expect(error).toMatchObject({ code: "pdfWrongPassword" });
    expect(state.locked).toBe(true);

    unlockPdfFile.mockResolvedValueOnce(new Blob(["%PDF-open"]));
    await act(async () => state.unlock("right"));
    await settle();
    expect(state.locked).toBe(false);
    expect(state.pages).toBe(2);
    expect(state.file?.name).toBe("secret.pdf");
    expect(state.file?.size).toBe("%PDF-open".length);
    expect(state.files).toHaveLength(1);
  });

  it("drops the unlocked copy when another file was picked meanwhile", async () => {
    inspectPdfFile.mockResolvedValue({ pages: 1, encrypted: true });
    pdfNeedsPassword.mockResolvedValue(true);
    await act(async () => state.pick([pdf("a.pdf")]));
    await settle();
    let finish!: (b: Blob) => void;
    unlockPdfFile.mockReturnValueOnce(new Promise<Blob>((r) => (finish = r)));
    const pending = state.unlock("pw");
    const other = pdf("b.pdf");
    await act(async () => state.pick([other]));
    await settle();
    await act(async () => {
      finish(new Blob(["%PDF-open"]));
      await pending;
    });
    expect(state.files.map((f) => f.file)).toEqual([other]);
  });

  it("marks an unreadable PDF as broken but keeps the file", async () => {
    inspectPdfFile.mockResolvedValue({ pages: null, encrypted: false });
    const file = pdf();
    await act(async () => state.pick([file]));
    await settle();
    expect(state.file).toBe(file);
    expect(state).toMatchObject({ pages: null, broken: true, locked: false });
  });
});
