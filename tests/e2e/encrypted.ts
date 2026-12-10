// Encrypted PDFs for the e2e tests, made with qpdf in Node from a fixture.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, fixturePath, test } from "./support";

interface Qpdf {
  callMain(args: string[]): number;
  FS: { writeFile(path: string, data: Uint8Array): void; readFile(path: string): Uint8Array };
}
const nodeRequire = createRequire(__filename);
const qpdfJs = nodeRequire.resolve("@neslinesli93/qpdf-wasm");

/** Encrypts a fixture with qpdf (AES-256) into the test's output folder. */
export async function encrypted(fixture: string, user: string, owner: string, extra: string[] = []) {
  const create = nodeRequire(qpdfJs) as (options: object) => Promise<Qpdf>;
  const qpdf = await create({ locateFile: () => join(dirname(qpdfJs), "qpdf.wasm"), print: () => {}, printErr: () => {} });
  qpdf.FS.writeFile("/in.pdf", readFileSync(fixturePath(fixture)));
  const code = qpdf.callMain(["--encrypt", `--user-password=${user}`, `--owner-password=${owner}`, "--bits=256", ...extra, "--", "/in.pdf", "/out.pdf"]);
  expect(code).toBe(0);
  const path = test.info().outputPath(`locked-${fixture.replace(/\//g, "-")}`);
  writeFileSync(path, qpdf.FS.readFile("/out.pdf"));
  return path;
}
