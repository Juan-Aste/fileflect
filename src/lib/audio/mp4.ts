// A cut-off M4A/MP4 (a download that stopped halfway) keeps its `ftyp` and `mdat`
// boxes but never gets its `moov` box, which holds the track list. The demuxer then
// sees a file with no tracks, and "no audio track" would be the wrong message.

const HEADER = 8;

/**
 * Whether `file` is an MP4-family file (starts with an `ftyp` box) with media data (`mdat`) whose top-level
 * boxes don't include a complete `moov` box, so it is damaged or cut off.
 */
export async function isIncompleteMp4(file: Blob): Promise<boolean> {
  if (file.size < HEADER) return false;
  const head = new DataView(await file.slice(0, HEADER).arrayBuffer());
  if (head.getUint32(4) !== 0x66747970) return false; // "ftyp"
  let offset = 0;
  let sawMdat = false;
  while (offset + HEADER <= file.size) {
    const view = new DataView(await file.slice(offset, offset + 16).arrayBuffer());
    if (view.byteLength < HEADER) return true;
    let size = view.getUint32(0);
    const type = view.getUint32(4);
    if (size === 1) {
      if (view.byteLength < 16) return true;
      size = Number(view.getBigUint64(8));
    } else if (size === 0) size = file.size - offset; // the box runs to the end of the file
    if (size < HEADER) return false; // not a box we understand: leave the verdict to the demuxer
    const end = offset + size;
    if (type === 0x6d6f6f76) return end > file.size; // "moov"
    if (type === 0x6d646174) sawMdat = true; // "mdat"
    if (end > file.size) return sawMdat; // cut inside a box before any moov: damaged only if it was the media data
    offset = end;
  }
  return sawMdat; // media data but no moov (HEIC, AVIF and CMAF segments have no mdat/moov pair)
}
