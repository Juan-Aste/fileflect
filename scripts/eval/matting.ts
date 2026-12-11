// Support for task 21.4a (Remove background, edge quality without a new model): single-channel image
// helpers, the edge-refinement prototypes and the alpha-error metrics. Everything works on Float32Array
// planes with alpha in [0, 1]. Prototype code for the bench only: nothing here is used by src/.
import { edgeDistance } from "@/lib/bg-remove/people";

export interface Plane {
  data: Float32Array;
  width: number;
  height: number;
}

export const plane = (width: number, height: number, data = new Float32Array(width * height)): Plane => ({ data, width, height });

/** Area-average downscale of one channel (exact for any ratio). */
export function areaDown(src: Plane, tw: number, th: number): Plane {
  const { width, height, data } = src;
  const out = new Float32Array(tw * th);
  const sx = width / tw;
  const sy = height / th;
  for (let ty = 0; ty < th; ty++) {
    const y0 = ty * sy;
    const y1 = y0 + sy;
    for (let tx = 0; tx < tw; tx++) {
      const x0 = tx * sx;
      const x1 = x0 + sx;
      let acc = 0;
      let area = 0;
      for (let y = Math.floor(y0); y < Math.min(height, Math.ceil(y1)); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.min(width, Math.ceil(x1)); x++) {
          const w = (Math.min(x + 1, x1) - Math.max(x, x0)) * wy;
          acc += data[y * width + x]! * w;
          area += w;
        }
      }
      out[ty * tw + tx] = acc / area;
    }
  }
  return plane(tw, th, out);
}

/** Bilinear resize, sampling at pixel centres (same convention as cutout.ts `sample`). */
export function bilinear(src: Plane, tw: number, th: number): Plane {
  const { width: mw, height: mh, data } = src;
  const out = new Float32Array(tw * th);
  for (let y = 0; y < th; y++) {
    const fy = Math.min(Math.max(((y + 0.5) * mh) / th - 0.5, 0), mh - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(y0 + 1, mh - 1);
    const dy = fy - y0;
    for (let x = 0; x < tw; x++) {
      const fx = Math.min(Math.max(((x + 0.5) * mw) / tw - 0.5, 0), mw - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(x0 + 1, mw - 1);
      const dx = fx - x0;
      const top = data[y0 * mw + x0]! * (1 - dx) + data[y0 * mw + x1]! * dx;
      const bottom = data[y1 * mw + x0]! * (1 - dx) + data[y1 * mw + x1]! * dx;
      out[y * tw + x] = top * (1 - dy) + bottom * dy;
    }
  }
  return plane(tw, th, out);
}

/** Catmull-Rom (bicubic) resize, clamped to [0, 1]. */
export function bicubic(src: Plane, tw: number, th: number): Plane {
  const { width: mw, height: mh, data } = src;
  const out = new Float32Array(tw * th);
  const k = (t: number) => {
    const a = Math.abs(t);
    if (a < 1) return 1.5 * a ** 3 - 2.5 * a ** 2 + 1;
    if (a < 2) return -0.5 * a ** 3 + 2.5 * a ** 2 - 4 * a + 2;
    return 0;
  };
  const at = (x: number, y: number) => data[Math.min(mh - 1, Math.max(0, y)) * mw + Math.min(mw - 1, Math.max(0, x))]!;
  for (let y = 0; y < th; y++) {
    const fy = ((y + 0.5) * mh) / th - 0.5;
    const iy = Math.floor(fy);
    const wy = [k(fy - iy + 1), k(fy - iy), k(fy - iy - 1), k(fy - iy - 2)];
    for (let x = 0; x < tw; x++) {
      const fx = ((x + 0.5) * mw) / tw - 0.5;
      const ix = Math.floor(fx);
      let v = 0;
      for (let j = 0; j < 4; j++) {
        const wx = k(fx - ix + 1 - j);
        if (wx === 0) continue;
        for (let i = 0; i < 4; i++) v += at(ix - 1 + j, iy - 1 + i) * wx * wy[i]!;
      }
      out[y * tw + x] = Math.min(1, Math.max(0, v));
    }
  }
  return plane(tw, th, out);
}

/** Separable Gaussian blur (clamped borders). */
export function gaussian(src: Plane, sigma: number): Plane {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((a, b) => a + b, 0);
  const { width: w, height: h, data } = src;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let k = -r; k <= r; k++) v += data[y * w + Math.min(w - 1, Math.max(0, x + k))]! * kernel[k + r]!;
      tmp[y * w + x] = v / sum;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let k = -r; k <= r; k++) v += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x]! * kernel[k + r]!;
      out[y * w + x] = v / sum;
    }
  return plane(w, h, out);
}

/** Mean over a (2r+1)² window, clipped at the borders (integral image, O(n)). */
export function boxMean(data: Float32Array, w: number, h: number, r: number): Float32Array {
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x]!;
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1]! + row;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const s = sat[y1 * (w + 1) + x1]! - sat[y0 * (w + 1) + x1]! - sat[y1 * (w + 1) + x0]! + sat[y0 * (w + 1) + x0]!;
      out[y * w + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** RGB(A) bytes → three float planes in [0, 1]. */
export function rgbPlanes(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, channels = 4): [Float32Array, Float32Array, Float32Array] {
  const n = w * h;
  const out: [Float32Array, Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c][i] = rgba[i * channels + c]! / 255;
  return out;
}

/**
 * Colour guided filter (He, Sun, Tang 2010): the alpha p is re-fitted, in every (2r+1)² window, as a
 * linear function of the photo's RGB, so its edges follow the colour edges of the full-size photo.
 */
export function guidedFilter(guide: [Float32Array, Float32Array, Float32Array], p: Plane, r: number, eps: number): Plane {
  const { width: w, height: h } = p;
  const n = w * h;
  const box = (d: Float32Array) => boxMean(d, w, h, r);
  const [I0, I1, I2] = guide;
  const mul = (a: Float32Array, b: Float32Array) => {
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = a[i]! * b[i]!;
    return o;
  };
  const mI = [box(I0), box(I1), box(I2)];
  const mp = box(p.data);
  const mIp = [box(mul(I0, p.data)), box(mul(I1, p.data)), box(mul(I2, p.data))];
  const v00 = box(mul(I0, I0));
  const v01 = box(mul(I0, I1));
  const v02 = box(mul(I0, I2));
  const v11 = box(mul(I1, I1));
  const v12 = box(mul(I1, I2));
  const v22 = box(mul(I2, I2));
  const a0 = new Float32Array(n);
  const a1 = new Float32Array(n);
  const a2 = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m0 = mI[0]![i]!;
    const m1 = mI[1]![i]!;
    const m2 = mI[2]![i]!;
    const c0 = mIp[0]![i]! - m0 * mp[i]!;
    const c1 = mIp[1]![i]! - m1 * mp[i]!;
    const c2 = mIp[2]![i]! - m2 * mp[i]!;
    const s00 = v00[i]! - m0 * m0 + eps;
    const s01 = v01[i]! - m0 * m1;
    const s02 = v02[i]! - m0 * m2;
    const s11 = v11[i]! - m1 * m1 + eps;
    const s12 = v12[i]! - m1 * m2;
    const s22 = v22[i]! - m2 * m2 + eps;
    // Inverse of the symmetric 3×3 covariance.
    const i00 = s11 * s22 - s12 * s12;
    const i01 = s02 * s12 - s01 * s22;
    const i02 = s01 * s12 - s02 * s11;
    const i11 = s00 * s22 - s02 * s02;
    const i12 = s01 * s02 - s00 * s12;
    const i22 = s00 * s11 - s01 * s01;
    const det = s00 * i00 + s01 * i01 + s02 * i02;
    a0[i] = (c0 * i00 + c1 * i01 + c2 * i02) / det;
    a1[i] = (c0 * i01 + c1 * i11 + c2 * i12) / det;
    a2[i] = (c0 * i02 + c1 * i12 + c2 * i22) / det;
    b[i] = mp[i]! - a0[i]! * m0 - a1[i]! * m1 - a2[i]! * m2;
  }
  const ma0 = box(a0);
  const ma1 = box(a1);
  const ma2 = box(a2);
  const mb = box(b);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.min(1, Math.max(0, ma0[i]! * I0[i]! + ma1[i]! * I1[i]! + ma2[i]! * I2[i]! + mb[i]!));
  return plane(w, h, out);
}

/** Distance (px) of every pixel to the 0.5 contour of an alpha plane. */
export function contourDistance(a: Plane): Float32Array {
  const inside = new Uint8Array(a.data.length);
  for (let i = 0; i < inside.length; i++) inside[i] = a.data[i]! >= 0.5 ? 1 : 0;
  return edgeDistance(inside, a.width, a.height);
}

/**
 * Edge matting on the trimap band: inside a band of `half` px around the prior's 0.5 contour, the alpha is
 * the projection of the pixel's colour on the line between the local mean foreground and background colours
 * (sure pixels within `reach` px, from box filters). Where the two colours are too close, the prior stays.
 */
export function bandMatting(guide: [Float32Array, Float32Array, Float32Array], prior: Plane, half: number, reach: number, minContrast = 0.08, guard = false): Plane {
  const { width: w, height: h } = prior;
  const n = w * h;
  const dist = contourDistance(prior);
  const fg = new Float32Array(n);
  const bg = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (dist[i]! <= half) continue;
    if (prior.data[i]! >= 0.5) fg[i] = 1;
    else bg[i] = 1;
  }
  const mf = boxMean(fg, w, h, reach);
  const mb = boxMean(bg, w, h, reach);
  const F: Float32Array[] = [];
  const B: Float32Array[] = [];
  const F2: Float32Array[] = [];
  const B2: Float32Array[] = [];
  for (let c = 0; c < 3; c++) {
    const xf = new Float32Array(n);
    const xb = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      xf[i] = guide[c]![i]! * fg[i]!;
      xb[i] = guide[c]![i]! * bg[i]!;
    }
    F.push(boxMean(xf, w, h, reach));
    B.push(boxMean(xb, w, h, reach));
    if (guard) {
      for (let i = 0; i < n; i++) {
        xf[i] = xf[i]! * guide[c]![i]!;
        xb[i] = xb[i]! * guide[c]![i]!;
      }
      F2.push(boxMean(xf, w, h, reach));
      B2.push(boxMean(xb, w, h, reach));
    }
  }
  const out = Float32Array.from(prior.data);
  for (let i = 0; i < n; i++) {
    if (dist[i]! > half || mf[i]! === 0 || mb[i]! === 0) continue;
    let num = 0;
    let den = 0;
    let spread = 0;
    for (let c = 0; c < 3; c++) {
      const f = F[c]![i]! / mf[i]!;
      const b = B[c]![i]! / mb[i]!;
      num += (guide[c]![i]! - b) * (f - b);
      den += (f - b) * (f - b);
      if (guard) spread += Math.max(0, F2[c]![i]! / mf[i]! - f * f) + Math.max(0, B2[c]![i]! / mb[i]! - b * b);
    }
    if (Math.sqrt(den) < minContrast) continue;
    const projected = Math.min(1, Math.max(0, num / den));
    // With `guard`, textured surroundings (stripes, noise, fur) make the two means unreliable: the more the
    // colours spread compared with the fg–bg distance, the more the prior is kept.
    const ratio = guard ? Math.sqrt(spread / den) : 0;
    const weight = Math.min(1, Math.max(0, (0.6 - ratio) / 0.35));
    out[i] = weight * projected + (1 - weight) * prior.data[i]!;
  }
  return plane(w, h, out);
}

/** Error of an alpha plane against the reference (both [0, 1], same size). */
export function alphaMetrics(pred: Plane, ref: Plane, refDist: Float32Array, zone: number) {
  const n = ref.data.length;
  let sad = 0;
  let sq = 0;
  let zSad = 0;
  let zCount = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(pred.data[i]! - ref.data[i]!);
    sad += d;
    sq += d * d;
    if (refDist[i]! <= zone) {
      zSad += d;
      zCount++;
    }
  }
  // Gradient error (Rhemann et al. 2009): Gaussian-derivative magnitudes, σ = 1.4, over the edge zone.
  const gp = gradMag(gaussian(pred, 1.4));
  const gr = gradMag(gaussian(ref, 1.4));
  let grad = 0;
  for (let i = 0; i < n; i++) if (refDist[i]! <= zone) grad += (gp[i]! - gr[i]!) ** 2;
  // Where the predicted 0.5 contour lies, measured as distance to the reference contour (saw teeth show up here).
  const predDist = contourDistance(pred);
  const disp: number[] = [];
  for (let i = 0; i < n; i++) if (predDist[i]! <= 1) disp.push(Math.max(0, refDist[i]! - 1));
  disp.sort((a, b) => a - b);
  const mean = disp.length ? disp.reduce((a, b) => a + b, 0) / disp.length : 0;
  const offsets = edgeOffsets(pred, ref, zone);
  return {
    edgeOffsetRms: offsets.length ? Math.sqrt(offsets.reduce((a, d) => a + d * d, 0) / offsets.length) : 0,
    edgeOffsetP95: offsets.length ? offsets.map(Math.abs).sort((a, b) => a - b)[Math.floor(offsets.length * 0.95)]! : 0,
    sadK: sad / 1000,
    mse: sq / n,
    edgeMad: zCount ? zSad / zCount : 0,
    gradErr: zCount ? (grad / zCount) * 1000 : 0,
    contourMean: mean,
    contourP95: disp.length ? disp[Math.floor(disp.length * 0.95)]! : 0,
    transition: transitionWidth(pred),
  };
}

/**
 * Sub-pixel position error of the edge: along every row and column, each place where the reference crosses
 * 0.5 steeply (a step of ≥ 0.3 between neighbours) is matched with the nearest crossing of the same direction
 * in the prediction (within `reach` px); the difference of the two interpolated positions, in px. On a smooth
 * reference this is the amplitude of the saw teeth (plus any offset of the whole edge).
 */
export function edgeOffsets(pred: Plane, ref: Plane, reach: number): number[] {
  const { width: w, height: h } = ref;
  const out: number[] = [];
  const scan = (len: number, lines: number, at: (line: number, k: number) => number) => {
    for (let l = 0; l < lines; l++)
      for (let k = 0; k + 1 < len; k++) {
        const r0 = ref.data[at(l, k)]!;
        const r1 = ref.data[at(l, k + 1)]!;
        const up = r0 < 0.5 && r1 >= 0.5;
        if (!(up || (r0 >= 0.5 && r1 < 0.5)) || Math.abs(r1 - r0) < 0.3) continue;
        const pos = k + (0.5 - r0) / (r1 - r0);
        let best = Infinity;
        for (let j = Math.max(0, k - reach); j + 1 < Math.min(len, k + reach + 1); j++) {
          const p0 = pred.data[at(l, j)]!;
          const p1 = pred.data[at(l, j + 1)]!;
          if (up ? p0 < 0.5 && p1 >= 0.5 : p0 >= 0.5 && p1 < 0.5) {
            const d = j + (0.5 - p0) / (p1 - p0) - pos;
            if (Math.abs(d) < Math.abs(best)) best = d;
          }
        }
        if (Number.isFinite(best)) out.push(best);
      }
  };
  scan(w, h, (y, x) => y * w + x);
  scan(h, w, (x, y) => y * w + x);
  return out;
}

/** Guided-filter outputs leave faint values far from the edge: anything under 2 % or over 98 % is snapped. */
export function snap(a: Plane, lo = 0.02, hi = 0.98): Plane {
  for (let i = 0; i < a.data.length; i++) a.data[i] = a.data[i]! < lo ? 0 : a.data[i]! > hi ? 1 : a.data[i]!;
  return a;
}

function gradMag(p: Plane): Float32Array {
  const { width: w, height: h, data } = p;
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (data[i + 1]! - data[i - 1]!) / 2;
      const gy = (data[i + w]! - data[i - w]!) / 2;
      out[i] = Math.hypot(gx, gy);
    }
  return out;
}

/** Same definition as `edgeStats` in families/fondo.ts: semi-transparent pixels per pixel of 0.5 border. */
export function transitionWidth(a: Plane): number {
  const { width: w, height: h, data } = a;
  const q = (i: number) => Math.round(data[i]! * 255);
  let border = 0;
  let band = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = q(i);
      if (v > 0 && v < 255) band++;
      const here = v >= 128;
      if ((q(i + 1) >= 128) !== here || (q(i - 1) >= 128) !== here || (q(i + w) >= 128) !== here || (q(i - w) >= 128) !== here) border++;
    }
  return border ? band / border : 0;
}
