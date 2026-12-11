// Synthetic scenes for task 21.4a: every image is composited from an exact, soft reference alpha
// (I = αF + (1 − α)B), so the error of a cutout can be measured pixel by pixel. All drawn by this script
// (own work, no third-party images), seeded so every run gives the same pixels.
import type { Plane } from "../matting";

export interface Scene {
  name: string;
  note: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  alpha: Plane;
}

type RGB = [number, number, number];
type Sdf = (x: number, y: number) => number;

const W = 1440;
const H = 1080;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise in [0, 1] with features of about `cell` px. */
function valueNoise(seed: number, cell: number): (x: number, y: number) => number {
  const r = rng(seed);
  const gw = Math.ceil(W / cell) + 2;
  const gh = Math.ceil(H / cell) + 2;
  const grid = Float32Array.from({ length: gw * gh }, () => r());
  return (x, y) => {
    const fx = x / cell;
    const fy = y / cell;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const s = (t: number) => t * t * (3 - 2 * t);
    const dx = s(fx - x0);
    const dy = s(fy - y0);
    const g = (i: number, j: number) => grid[j * gw + i]!;
    return (g(x0, y0) * (1 - dx) + g(x0 + 1, y0) * dx) * (1 - dy) + (g(x0, y0 + 1) * (1 - dx) + g(x0 + 1, y0 + 1) * dx) * dy;
  };
}

// --- signed distance functions (px; negative inside) ---
const circle = (cx: number, cy: number, r: number): Sdf => (x, y) => Math.hypot(x - cx, y - cy) - r;
const ellipse = (cx: number, cy: number, rx: number, ry: number): Sdf => (x, y) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
function box(cx: number, cy: number, hw: number, hh: number, radius = 0, angle = 0): Sdf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return (x, y) => {
    const px = Math.abs((x - cx) * c + (y - cy) * s) - (hw - radius);
    const py = Math.abs(-(x - cx) * s + (y - cy) * c) - (hh - radius);
    return Math.hypot(Math.max(px, 0), Math.max(py, 0)) + Math.min(Math.max(px, py), 0) - radius;
  };
}
function polygon(points: [number, number][]): Sdf {
  return (x, y) => {
    let d = Infinity;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[j]!;
      const [bx, by] = points[i]!;
      const ex = bx - ax;
      const ey = by - ay;
      const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
      d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey));
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -d : d;
  };
}
const union = (...s: Sdf[]): Sdf => (x, y) => Math.min(...s.map((f) => f(x, y)));
const minus = (a: Sdf, b: Sdf): Sdf => (x, y) => Math.max(a(x, y), -b(x, y));
const ring = (cx: number, cy: number, r: number, w: number): Sdf => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - w / 2;

/** Area coverage of a shape from its distance field (exact for straight edges, close for curves). */
function fill(alpha: Float32Array, sdf: Sdf) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = sdf(x + 0.5, y + 0.5);
      if (d >= 1) continue;
      const cov = Math.min(1, Math.max(0, 0.5 - d));
      const i = y * W + x;
      alpha[i] = 1 - (1 - alpha[i]!) * (1 - cov);
    }
}

/** Thin strands (hair, fur, whiskers): polylines of width `w` px; under 1 px they are partly transparent. */
function strands(alpha: Float32Array, lines: { pts: [number, number][]; w: number }[]) {
  for (const { pts, w } of lines) {
    const touched = new Map<number, number>();
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, ay] = pts[s]!;
      const [bx, by] = pts[s + 1]!;
      const pad = w / 2 + 1;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
      const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + pad));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad));
      const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + pad));
      const ex = bx - ax;
      const ey = by - ay;
      const len2 = ex * ex + ey * ey || 1;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const t = Math.min(1, Math.max(0, ((px - ax) * ex + (py - ay) * ey) / len2));
          const d = Math.hypot(px - ax - t * ex, py - ay - t * ey);
          const cov = Math.min(1, Math.max(0, Math.min(w, 1) * Math.min(1, Math.max(0, w / 2 + 0.5 - d))));
          if (cov <= 0) continue;
          const i = y * W + x;
          touched.set(i, Math.max(touched.get(i) ?? 0, cov));
        }
    }
    // One strand counts once per pixel (its segments overlap at the joints).
    for (const [i, cov] of touched) alpha[i] = 1 - (1 - alpha[i]!) * (1 - cov);
  }
}

/** Wavy strands growing out of a shape's boundary points. */
function hair(seed: number, roots: [number, number][], opts: { count: number; len: [number, number]; w: [number, number]; curl: number; dir: (x: number, y: number) => number }) {
  const r = rng(seed);
  const lines: { pts: [number, number][]; w: number }[] = [];
  for (let k = 0; k < opts.count; k++) {
    const [sx, sy] = roots[Math.floor(r() * roots.length)]!;
    const len = opts.len[0] + r() * (opts.len[1] - opts.len[0]);
    const w = opts.w[0] + r() * (opts.w[1] - opts.w[0]);
    let a = opts.dir(sx, sy) + (r() - 0.5) * 0.6;
    const phase = r() * Math.PI * 2;
    const freq = 0.02 + r() * 0.03;
    const pts: [number, number][] = [[sx, sy]];
    let x = sx;
    let y = sy;
    for (let t = 4; t <= len; t += 4) {
      a += Math.sin(phase + t * freq) * opts.curl * 0.08 + (r() - 0.5) * 0.04;
      x += Math.cos(a) * 4;
      y += Math.sin(a) * 4;
      pts.push([x, y]);
    }
    lines.push({ pts, w });
  }
  return lines;
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number, from: number, to: number, n: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const t = from + ((to - from) * i) / (n - 1);
    return [cx + Math.cos(t) * rx * 0.97, cy + Math.sin(t) * ry * 0.97] as [number, number];
  });
}

function compose(name: string, note: string, alpha: Float32Array, fg: (x: number, y: number) => RGB, bg: (x: number, y: number) => RGB, noise: number, seed: number): Scene {
  const r = rng(seed);
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const a = alpha[i]!;
      const f = a > 0 ? fg(x, y) : ([0, 0, 0] as RGB);
      const b = a < 1 ? bg(x, y) : ([0, 0, 0] as RGB);
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = a * f[c]! + (1 - a) * b[c]! + (r() + r() + r() - 1.5) * 2 * noise;
      rgba[i * 4 + 3] = 255;
    }
  return { name, note, width: W, height: H, rgba, alpha: { data: alpha, width: W, height: H } };
}

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const vgrad = (top: RGB, bottom: RGB) => (_x: number, y: number) => mix(top, bottom, y / H);
const textured = (base: RGB, amp: number, seed: number, cell = 24) => {
  const n1 = valueNoise(seed, cell);
  const n2 = valueNoise(seed + 1, cell / 4);
  return (x: number, y: number): RGB => {
    const v = (n1(x, y) - 0.5) * amp + (n2(x, y) - 0.5) * amp * 0.5;
    return [base[0] + v, base[1] + v, base[2] + v];
  };
};
const stripes = (a: RGB, b: RGB, period: number) => (x: number, y: number): RGB => (Math.floor((x + y * 0.3) / period) % 2 ? a : b);

/** The ~19 synthetic scenes (person.jpg, the only licensed photo, is added by the runner). */
export function scenes(): Scene[] {
  const out: Scene[] = [];
  const blank = () => new Float32Array(W * H);
  const add = (s: Scene) => out.push(s);

  // 1–3: loose hair over a head.
  for (const [k, cfg] of (
    [
      ["pelo-suelto", "cabeza con 500 mechones finos (0,5–2 px) hacia arriba y a los lados, fondo claro en degradé", 11, [92, 60, 38], vgrad([226, 232, 240], [180, 196, 214]), 0.6, 2],
      ["pelo-rizado", "pelo rizado (0,6–2,5 px) sobre fondo con textura verde", 12, [40, 28, 20], textured([110, 150, 100], 50, 3), 2.2, 2],
      ["pelo-rubio-fondo-oscuro", "mechones rubios finos sobre fondo azul oscuro", 13, [222, 196, 130], vgrad([20, 30, 60], [10, 14, 30]), 0.8, 2],
    ] as const
  ).entries()) {
    const [name, note, seed, color, bg, curl] = cfg;
    const a = blank();
    const head = union(ellipse(720, 640, 230, 290), box(720, 1040, 380, 140, 120));
    fill(a, head);
    const roots = ellipsePoints(720, 640, 230, 290, Math.PI * 1.05, Math.PI * 1.95, 120);
    strands(a, hair(seed, roots, { count: 500, len: [120, 320], w: [0.5, 2 + k * 0.25], curl, dir: (x, y) => Math.atan2(y - 700, x - 720) }));
    const n = valueNoise(seed, 40);
    add(compose(name, note, a, (x, y) => mix(color as RGB, [color[0] * 0.6, color[1] * 0.6, color[2] * 0.6], n(x, y)), bg, 2, seed));
  }

  // 4–6: products.
  {
    const a = blank();
    fill(a, union(box(720, 640, 170, 300, 50), box(720, 300, 60, 80, 10), box(720, 205, 70, 30, 6)));
    const shadow = ellipse(760, 950, 260, 40);
    add(compose("producto-botella", "botella (rectángulos redondeados) sobre fondo blanco con sombra suave", a, (x) => mix([30, 110, 70], [70, 170, 120], Math.abs(x - 720) / 170), (x, y) => {
      const s = Math.max(0, Math.min(1, -shadow(x, y) / 40 + 0.5));
      return mix([246, 246, 246], [170, 170, 170], s * 0.7);
    }, 2, 4));
  }
  {
    const a = blank();
    fill(a, box(720, 540, 330, 220, 4, (17 * Math.PI) / 180));
    add(compose("producto-caja-girada", "caja roja girada 17° (bordes diagonales rectos) sobre celeste", a, () => [200, 40, 40], () => [170, 210, 235], 2, 5));
  }
  {
    const a = blank();
    fill(a, union(box(650, 560, 220, 260, 30), minus(ring(880, 560, 120, 50), box(760, 560, 120, 200))));
    add(compose("producto-taza", "taza con asa (agujero dentro del asa) sobre madera clara", a, () => [245, 240, 230], textured([196, 160, 110], 40, 6, 60), 2, 6));
  }

  // 7–8: animals with fur.
  for (const [name, note, seed, color, bg] of [
    ["animal-gato", "gato (cuerpo, cabeza, orejas) con pelaje corto en todo el borde y bigotes, fondo de pasto", 21, [210, 130, 50] as RGB, textured([90, 140, 60], 60, 7, 16)],
    ["animal-perro-oscuro", "perro marrón oscuro con pelaje sobre alfombra beige con textura", 22, [70, 45, 30] as RGB, textured([200, 185, 160], 40, 8, 10)],
  ] as const) {
    const a = blank();
    const body = union(ellipse(780, 700, 330, 200), circle(520, 440, 150), polygon([[400, 360], [430, 220], [500, 320]]), polygon([[560, 310], [640, 210], [650, 340]]));
    fill(a, body);
    const roots: [number, number][] = [];
    for (let i = 0; i < 1600; i++) {
      const t = (i / 1600) * Math.PI * 2;
      const pts: [number, number][] = [[780 + Math.cos(t) * 326, 700 + Math.sin(t) * 196], [520 + Math.cos(t) * 147, 440 + Math.sin(t) * 147]];
      for (const p of pts) if (body(p[0], p[1]) > -6) roots.push(p);
    }
    const fur = hair(seed, roots, { count: 1400, len: [8, 22], w: [0.6, 1.6], curl: 0.3, dir: (x, y) => (x < 650 ? Math.atan2(y - 440, x - 520) : Math.atan2(y - 700, x - 780)) });
    const whiskers = [-1, 1].flatMap((side) => [0, 1, 2].map((j) => ({ pts: [[520 + side * 40, 480 + j * 8], [520 + side * 190, 460 + j * 30]] as [number, number][], w: 1 })));
    strands(a, [...fur, ...whiskers]);
    const n = valueNoise(seed, 30);
    add(compose(name, note, a, (x, y) => mix(color, [color[0] * 0.7, color[1] * 0.7, color[2] * 0.7], n(x, y)), bg, 2, seed));
  }

  // 9–11: objects with holes.
  {
    const a = blank();
    fill(a, ring(720, 540, 260, 110));
    add(compose("agujeros-anillo", "anillo grueso: el centro es fondo", a, () => [230, 190, 60], stripes([60, 60, 90], [90, 90, 130], 40), 2, 9));
  }
  {
    const a = blank();
    let s: Sdf = box(720, 540, 420, 300, 20);
    for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 7; gx++) s = minus(s, box(410 + gx * 104, 300 + gy * 120, 34, 42, 6));
    fill(a, s);
    add(compose("agujeros-rejilla", "placa con 35 agujeros (rejilla) sobre fondo con textura", a, () => [70, 80, 95], textured([220, 200, 170], 60, 10, 20), 2, 10));
  }
  {
    const a = blank();
    fill(a, union(ring(500, 380, 90, 34), ring(500, 700, 90, 34), polygon([[570, 420], [1250, 520], [1250, 560], [600, 470]]), polygon([[570, 660], [1250, 560], [1250, 520], [600, 610]])));
    add(compose("agujeros-tijeras", "tijeras: dos ojos (agujeros) y hojas en punta", a, (x) => (x < 640 ? [30, 90, 200] : [190, 195, 205]), vgrad([250, 250, 245], [225, 225, 215]), 2, 11));
  }

  // 12–14: logos (flat colours, sharp corners, thin strokes).
  {
    const a = blank();
    const letters = union(
      polygon([[300, 340], [460, 340], [460, 400], [370, 400], [370, 500], [440, 500], [440, 560], [370, 560], [370, 740], [300, 740]]),
      polygon([[520, 340], [590, 340], [590, 680], [720, 680], [720, 740], [520, 740]]),
      polygon([[780, 740], [880, 340], [960, 340], [1060, 740], [990, 740], [970, 650], [870, 650], [850, 740]]),
      polygon([[1100, 340], [1170, 340], [1250, 560], [1250, 340], [1300, 340], [1300, 740], [1240, 740], [1150, 520], [1150, 740], [1100, 740]]),
    );
    fill(a, minus(letters, polygon([[890, 590], [950, 590], [920, 450]])));
    add(compose("logo-letras", "letras de bloque (esquinas vivas, diagonales, un agujero en la A), colores planos", a, () => [20, 20, 20], () => [255, 210, 0], 0, 12));
  }
  {
    const a = blank();
    const star = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 130 : 320;
      const t = -Math.PI / 2 + (i * Math.PI) / 5;
      return [720 + Math.cos(t) * r, 540 + Math.sin(t) * r] as [number, number];
    });
    fill(a, union(polygon(star), ring(720, 540, 420, 30)));
    add(compose("logo-estrella", "estrella de 5 puntas dentro de un aro, blanco sobre azul", a, () => [255, 255, 255], () => [20, 60, 160], 0, 13));
  }
  {
    const a = blank();
    fill(a, union(ring(720, 540, 300, 3), box(720, 540, 260, 1.5, 0, Math.PI / 4), box(720, 540, 260, 1.5, 0, -Math.PI / 4), ring(720, 540, 150, 2.5)));
    add(compose("logo-trazo-fino", "logo de trazos finos (2–3 px): aros y diagonales, negro sobre blanco", a, () => [10, 10, 10], () => [250, 250, 250], 0, 14));
  }

  // 15–16: low light.
  {
    const a = blank();
    fill(a, union(ellipse(720, 480, 180, 230), box(720, 1000, 420, 260, 160)));
    add(compose("poca-luz-silueta", "silueta de persona oscura sobre fondo oscuro, con ruido fuerte (σ ≈ 8)", a, () => [48, 40, 36], vgrad([28, 30, 40], [18, 18, 24]), 8, 15));
  }
  {
    const a = blank();
    fill(a, union(box(720, 600, 160, 280, 40), box(720, 270, 50, 70, 8)));
    add(compose("poca-luz-producto", "botella gris oscura sobre negro, con ruido fuerte", a, (x) => mix([40, 40, 44], [70, 70, 76], Math.abs(x - 720) / 160), () => [14, 14, 16], 8, 16));
  }

  // 17–19: geometric controls.
  {
    const a = blank();
    fill(a, box(720, 540, 300, 300, 0, Math.PI / 6));
    add(compose("diagonal-cuadrado", "cuadrado girado 30°, colores planos: la prueba pura de escalones", a, () => [30, 30, 30], () => [240, 240, 240], 0, 17));
  }
  {
    const a = blank();
    fill(a, circle(720, 540, 380));
    add(compose("disco-grande", "disco grande, colores planos: curvas suaves", a, () => [200, 60, 140], () => [230, 245, 230], 0, 18));
  }
  {
    const a = blank();
    fill(a, union(ellipse(720, 560, 360, 260), circle(500, 330, 120)));
    add(compose("bajo-contraste", "figura beige sobre fondo beige apenas distinto", a, textured([205, 190, 165], 14, 19, 50), textured([190, 180, 160], 14, 20, 50), 2, 19));
  }
  return out;
}
