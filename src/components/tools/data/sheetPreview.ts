import { previewSpreadsheet } from "@/lib/data/client";
import type { ShellOutput } from "../shell/state";

/** Only this many results get a preview (the downloads have all of them). */
const MAX_PREVIEWS = 5;

/**
 * Adds to the first outputs of a spreadsheet tool what the user sees before
 * downloading: the text of a CSV or JSON result as it will be downloaded, or the
 * first rows of a workbook (read back from the result itself, in the data
 * worker). A result that can't be read for the preview stays without one; the
 * download is unaffected.
 */
export async function withSheetPreviews(outputs: ShellOutput[], signal?: AbortSignal): Promise<ShellOutput[]> {
  let given = 0;
  return Promise.all(
    outputs.map(async (output): Promise<ShellOutput> => {
      if (output.kind !== "file" || given++ >= MAX_PREVIEWS) return output;
      try {
        if (/\.(json|csv)$/i.test(output.name)) return { ...output, preview: (await output.blob.text()).replace(/^\uFEFF/, "") };
        const table = await previewSpreadsheet(new File([output.blob], output.name, { type: output.blob.type }), { signal });
        return { ...output, table };
      } catch (error) {
        if (signal?.aborted) throw error;
        return output;
      }
    }),
  );
}
