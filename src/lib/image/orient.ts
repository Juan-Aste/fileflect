// Turning and mirroring by quarter turns, pixel-exact (no resampling). One
// implementation for "Rotate image" and for the orientation step of "Crop image".
import type { Rect, Size } from "./crop-rect";
import type { RawImage } from "./pixels";

export type QuarterTurn = 0 | 90 | 180 | 270;

/** Clockwise rotation, then the flips (the order "Rotate image" has always used). */
export interface Orientation {
  rotate: QuarterTurn;
  flipH: boolean;
  flipV: boolean;
}

export const UPRIGHT: Orientation = { rotate: 0, flipH: false, flipV: false };

export const isUpright = (o: Orientation) => o.rotate === 0 && !o.flipH && !o.flipV;

/** Size after the orientation: quarter turns swap width and height. */
export function orientedSize(size: Size, o: Orientation): Size {
  return o.rotate === 90 || o.rotate === 270 ? { width: size.height, height: size.width } : { width: size.width, height: size.height };
}

/** Where the pixel (x, y) of a `width` × `height` image ends up. */
function mapPoint(x: number, y: number, width: number, height: number, o: Orientation): [number, number] {
  let nx: number, ny: number;
  if (o.rotate === 90) [nx, ny] = [height - 1 - y, x];
  else if (o.rotate === 180) [nx, ny] = [width - 1 - x, height - 1 - y];
  else if (o.rotate === 270) [nx, ny] = [y, width - 1 - x];
  else [nx, ny] = [x, y];
  const out = orientedSize({ width, height }, o);
  if (o.flipH) nx = out.width - 1 - nx;
  if (o.flipV) ny = out.height - 1 - ny;
  return [nx, ny];
}

/** Rotates, then flips. Returns the same image when there is nothing to do. */
export function orientImage(image: RawImage, o: Orientation): RawImage {
  if (isUpright(o)) return image;
  const { width, height } = image;
  const size = orientedSize(image, o);
  // Whole pixels at a time: copy the RGBA bytes as one 32-bit value.
  const aligned = image.data.byteOffset % 4 === 0 ? image.data : image.data.slice();
  const src = new Uint32Array(aligned.buffer, aligned.byteOffset, width * height);
  const data = new Uint8ClampedArray(size.width * size.height * 4);
  const dst = new Uint32Array(data.buffer);
  // Each source row walks the destination with a fixed step.
  const [x0, y0] = mapPoint(0, 0, width, height, o);
  const [x1, y1] = mapPoint(1 % Math.max(1, width), 0, width, height, o);
  const step = width > 1 ? (y1 - y0) * size.width + (x1 - x0) : 0;
  for (let y = 0; y < height; y++) {
    const [sx, sy] = y === 0 ? [x0, y0] : mapPoint(0, y, width, height, o);
    let at = sy * size.width + sx;
    const row = y * width;
    for (let x = 0; x < width; x++, at += step) dst[at] = src[row + x]!;
  }
  return { data, width: size.width, height: size.height };
}

/** A rectangle of the image, in the same place after the orientation. */
export function orientRect(rect: Rect, image: Size, o: Orientation): Rect {
  const [ax, ay] = mapPoint(rect.x, rect.y, image.width, image.height, o);
  const [bx, by] = mapPoint(rect.x + rect.width - 1, rect.y + rect.height - 1, image.width, image.height, o);
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax) + 1, height: Math.abs(by - ay) + 1 };
}

/** One button of the crop tool, applied to the image as it is shown now. */
export type OrientStep = "left" | "right" | "flipH" | "flipV";

const STEP: Record<OrientStep, Orientation> = {
  right: { rotate: 90, flipH: false, flipV: false },
  left: { rotate: 270, flipH: false, flipV: false },
  flipH: { rotate: 0, flipH: true, flipV: false },
  flipV: { rotate: 0, flipH: false, flipV: true },
};

/**
 * The orientation after one more step. A vertical flip is a half turn plus a
 * horizontal one, so the result is kept as a rotation and at most a mirror:
 * every orientation then has a single form.
 */
export function addStep(o: Orientation, step: OrientStep): Orientation {
  const turn = (a: number, b: number) => ((((a + b) % 360) + 360) % 360) as QuarterTurn;
  let rotate: QuarterTurn = o.flipV ? turn(o.rotate, 180) : o.rotate;
  let mirror = o.flipH !== o.flipV;
  if (step === "flipH") mirror = !mirror;
  else if (step === "flipV") {
    mirror = !mirror;
    rotate = turn(rotate, 180);
  } else {
    // Turning a mirrored image right is the mirror of turning it left.
    const delta = step === "right" ? 90 : 270;
    rotate = turn(rotate, mirror ? 360 - delta : delta);
  }
  return { rotate, flipH: mirror, flipV: false };
}

/** The step as an orientation of its own (for moving the crop box with it). */
export const stepOrientation = (step: OrientStep): Orientation => STEP[step];
