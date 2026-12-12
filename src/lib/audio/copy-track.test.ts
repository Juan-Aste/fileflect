import { describe, expect, it } from "vitest";
import { copyAudioTrack } from "./convert";

// ASF header GUID: the first bytes of every WMV/WMA file.
const asf = [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0xa6, 0xd9, 0x00, 0xaa, 0x00, 0x62, 0xce, 0x6c];

describe("copyAudioTrack with old containers", () => {
  it("returns null for a WMV so the page converts it instead of failing", async () => {
    const wmv = new File([new Uint8Array([...asf, ...new Array(200).fill(0)])], "talk.wmv");
    expect(await copyAudioTrack(wmv)).toBeNull();
  });

  it("returns null for an old extension even without a known header", async () => {
    const avi = new File([new Uint8Array(300)], "clip.avi");
    expect(await copyAudioTrack(avi)).toBeNull();
  });

  it("still rejects an unknown file that is not an old format", async () => {
    const text = new File(["hello, this is plain text"], "notes.mp4");
    await expect(copyAudioTrack(text)).rejects.toMatchObject({ code: "unsupportedFormat" });
  });
});
