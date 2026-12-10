/**
 * Target shapes for the particle swarm. Each returns positions (x,y,z per particle) and colours
 * (r,g,b per particle) for exactly `n` particles, so any shape can morph into any other.
 * Layout values (centre offsets, view width) come from the stage so shapes sit beside the text.
 */

export type Shape = { pos: Float32Array; col: Float32Array };
export type Layout = { mobile: boolean; viewW: number; viewH: number };

const ACID: [number, number, number] = [0.91, 1, 0.3];
const VIOLET: [number, number, number] = [0.5, 0.36, 1];
const WHITE: [number, number, number] = [0.95, 0.95, 1];
const GOLD: [number, number, number] = [1, 0.78, 0.22];
const GOLD_LIGHT: [number, number, number] = [1, 0.92, 0.55];

/** Seeded random so shapes are the same on every visit (and every resize). */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function make(n: number): Shape {
  return { pos: new Float32Array(n * 3), col: new Float32Array(n * 3) };
}
function setCol(s: Shape, i: number, c: [number, number, number], k = 1) {
  s.col[i * 3] = c[0] * k;
  s.col[i * 3 + 1] = c[1] * k;
  s.col[i * 3 + 2] = c[2] * k;
}
function setPos(s: Shape, i: number, x: number, y: number, z: number) {
  s.pos[i * 3] = x;
  s.pos[i * 3 + 1] = y;
  s.pos[i * 3 + 2] = z;
}
function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function palette(r: number): [number, number, number] {
  return r < 0.68 ? ACID : r < 0.9 ? VIOLET : WHITE;
}

/** Hero: a dense sphere with a thin halo of dust around it. */
export function sphere(n: number, l: Layout): Shape {
  const s = make(n);
  const rand = rng(11);
  const cx = l.mobile ? 0 : l.viewW * 0.2;
  const cy = l.mobile ? l.viewH * 0.14 : 0.1;
  const R = l.mobile ? 1.9 : 2.6;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const halo = rand() < 0.1;
    let r: number, x: number, y: number, z: number;
    if (halo) {
      r = R * (1.3 + rand() * 1.4);
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      x = q * Math.cos(a);
      y = u;
      z = q * Math.sin(a);
    } else {
      r = R * (0.96 + rand() * 0.08);
      y = 1 - (i / (n - 1)) * 2;
      const q = Math.sqrt(1 - y * y);
      const a = i * golden;
      x = Math.cos(a) * q;
      z = Math.sin(a) * q;
    }
    setPos(s, i, cx + x * r, cy + y * r, z * r);
    setCol(s, i, palette(rand()), halo ? 0.45 : 1);
  }
  return s;
}

/**
 * Identity: the photo rebuilt from points. Brightness follows the photo's edges (so the face
 * and outline read like a hologram drawing) plus a little of its tone; depth follows tone.
 */
export function portrait(n: number, l: Layout, img: ImageData | null, fallback: Shape): Shape {
  if (!img) return fallback;
  const s = make(n);
  const rand = rng(23);
  const { width: W, height: H, data } = img;
  const lum = (x: number, y: number) => {
    const xi = Math.min(W - 1, Math.max(0, x | 0));
    const yi = Math.min(H - 1, Math.max(0, y | 0));
    const o = (yi * W + xi) * 4;
    return (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114) / 255;
  };
  const satAt = (x: number, y: number) => {
    const xi = Math.min(W - 1, Math.max(0, x | 0));
    const yi = Math.min(H - 1, Math.max(0, y | 0));
    const o = (yi * W + xi) * 4;
    const mx = Math.max(data[o], data[o + 1], data[o + 2]);
    const mn = Math.min(data[o], data[o + 1], data[o + 2]);
    return mx ? (mx - mn) / mx : 0;
  };
  const smooth = (a: number, b: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  // Rough cut-out: the room behind is grey and white with almost no colour, while skin is warm
  // and the hair and shirt are dark. Anything colourful or dark counts as the subject; the
  // corners fade out too, so whatever the cut-out misses falls away.
  const maskAt = (u: number, v: number) => {
    const px = u * W;
    const py = v * H;
    const subj = Math.min(1, smooth(0.1, 0.22, satAt(px, py)) + smooth(0.55, 0.3, lum(px, py)));
    const mx = (u - 0.5) / 0.58;
    const my = (v - 0.5) / 0.62;
    return Math.max(0, 1 - Math.pow(mx * mx + my * my, 2)) * subj;
  };
  // Pass 1: how much of the frame is subject, and its tonal range for a contrast stretch.
  let subjectCells = 0;
  let lo = 1;
  let hi = 0;
  const probe = 80;
  for (let r = 0; r < probe; r++) {
    for (let c = 0; c < probe; c++) {
      const u = (c + 0.5) / probe;
      const v = (r + 0.5) / probe;
      if (maskAt(u, v) > 0.15) {
        subjectCells++;
        const t = lum(u * W, v * H);
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
    }
  }
  const coverage = Math.max(0.15, subjectCells / (probe * probe));
  lo = lo + (hi - lo) * 0.05;
  hi = hi - (hi - lo) * 0.05;

  // Pass 2: a grid fine enough that the subject alone gets almost every particle.
  const aspect = W / H;
  const budget = Math.floor(n * 0.95);
  const cols = Math.round(Math.sqrt((budget / coverage) * aspect));
  const rows = Math.round(cols / aspect);
  const height = l.mobile ? l.viewH * 0.3 : Math.min(l.viewH * 0.82, 6.4);
  const width = height * aspect;
  const cx = l.mobile ? 0 : l.viewW * 0.22;
  const cy = l.mobile ? l.viewH * 0.27 : 0;
  const cell = width / cols;
  let i = 0;
  for (let r = 0; r < rows && i < budget; r++) {
    for (let c = 0; c < cols && i < budget; c++) {
      const u = (c + 0.5) / cols;
      const v = (r + 0.5) / rows;
      const mask = maskAt(u, v);
      if (mask < 0.12) continue;
      const px = u * W;
      const py = v * H;
      const raw = lum(px, py);
      const t = Math.pow(Math.min(1, Math.max(0, (raw - lo) / Math.max(0.05, hi - lo))), 1.15);
      const gx = lum(px + 0.7, py) - lum(px - 0.7, py);
      const gy = lum(px, py + 0.7) - lum(px, py - 0.7);
      const edge = Math.min(1, Math.sqrt(gx * gx + gy * gy) * 5);
      // Positive image inside the cut-out, like a hologram: skin bright, features dark.
      const glow = mask * Math.min(1.2, 0.12 + t * 1.05 + edge * 0.25);
      const jitter = (rand() - 0.5) * cell * 0.3;
      setPos(s, i, cx + (u - 0.5) * width + jitter, cy + (0.5 - v) * height + jitter, (t - 0.5) * 0.45 * mask);
      setCol(s, i, mix(VIOLET, t > 0.6 ? WHITE : ACID, Math.min(1, glow)), 0.04 + glow * 1.8);
      i++;
    }
  }
  // Leftovers drift around the portrait as dust.
  for (; i < n; i++) {
    setPos(s, i, cx + (rand() - 0.5) * width * 1.8, cy + (rand() - 0.5) * height * 1.3, (rand() - 0.5) * 3);
    setCol(s, i, palette(rand()), 0.25);
  }
  return s;
}

/** Numbers: four spinning rings, one behind each stat. */
export function rings(n: number, l: Layout): Shape {
  const s = make(n);
  const rand = rng(37);
  const R = l.mobile ? 0.95 : Math.min(1.25, l.viewW * 0.085);
  for (let i = 0; i < n; i++) {
    const k = i % 4;
    const cx = l.mobile ? (k % 2 ? 1 : -1) * l.viewW * 0.24 : (k - 1.5) * (l.viewW * 0.22);
    const cy = l.mobile ? (k < 2 ? 1 : -1) * l.viewH * 0.17 - l.viewH * 0.06 : -0.35;
    const a = rand() * Math.PI * 2;
    const inner = rand() < 0.25;
    const r = inner ? R * rand() * 0.8 : R * (1 + (rand() - 0.5) * 0.1);
    const tilt = l.mobile ? 0.2 + k * 0.08 : 0.35 + k * 0.25;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    setPos(s, i, cx + x, cy + y * Math.cos(tilt), y * Math.sin(tilt) + (rand() - 0.5) * 0.1);
    setCol(s, i, inner ? VIOLET : k === 0 ? ACID : palette(rand()), inner ? 0.35 : 1);
  }
  return s;
}

/** Work: particles line a tunnel that streams past the camera. Updated every frame. */
export function tunnelBase(n: number): { r: Float32Array; a: Float32Array; z: Float32Array; col: Float32Array } {
  const rand = rng(41);
  const r = new Float32Array(n);
  const a = new Float32Array(n);
  const z = new Float32Array(n);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    r[i] = 4 + rand() * 2.6;
    a[i] = rand() * Math.PI * 2;
    z[i] = rand();
    const c = rand() < 0.55 ? VIOLET : rand() < 0.75 ? ACID : WHITE;
    col[i * 3] = c[0] * 0.8;
    col[i * 3 + 1] = c[1] * 0.8;
    col[i * 3 + 2] = c[2] * 0.8;
  }
  return { r, a, z, col };
}
export const TUNNEL_LEN = 70;
export function tunnel(out: Shape, base: ReturnType<typeof tunnelBase>, travel: number, time: number) {
  const n = base.r.length;
  for (let i = 0; i < n; i++) {
    const z = (((base.z[i] * TUNNEL_LEN + travel) % TUNNEL_LEN) + TUNNEL_LEN) % TUNNEL_LEN;
    const a = base.a[i] + time * 0.05;
    const p = i * 3;
    out.pos[p] = Math.cos(a) * base.r[i];
    out.pos[p + 1] = Math.sin(a) * base.r[i];
    out.pos[p + 2] = 7 - z;
  }
  out.col.set(base.col);
}

/** Experience: a circuit board floor of traces and pads. */
export function circuit(n: number, l: Layout): Shape {
  const s = make(n);
  const rand = rng(53);
  const step = 1.1;
  const y = -2.4;
  const xs = l.viewW * 0.75;
  for (let i = 0; i < n; i++) {
    const kind = rand();
    let x: number, z: number;
    if (kind < 0.45) {
      // trace running along x
      z = -16 + Math.round(rand() * 17) * step;
      x = (rand() - 0.5) * xs * 2;
    } else if (kind < 0.9) {
      x = Math.round((rand() - 0.5) * (xs * 2) / step) * step;
      z = -16 + rand() * 19;
    } else {
      // pads at junctions
      x = Math.round((rand() - 0.5) * (xs * 2) / step) * step + (rand() - 0.5) * 0.22;
      z = -16 + Math.round(rand() * 17) * step + (rand() - 0.5) * 0.22;
    }
    setPos(s, i, x, y + (rand() - 0.5) * 0.03, z);
    const pad = kind >= 0.9;
    setCol(s, i, pad ? ACID : rand() < 0.2 ? ACID : VIOLET, pad ? 1 : 0.5);
  }
  return s;
}

/** Stack: a small core with a tilted ring, like a planet. */
export function orbit(n: number, l: Layout): Shape {
  const s = make(n);
  const rand = rng(67);
  const k = l.mobile ? 0.6 : 1;
  const tilt = 1.15;
  for (let i = 0; i < n; i++) {
    if (rand() < 0.22) {
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      const r = 0.85 * k * Math.cbrt(rand());
      setPos(s, i, q * Math.cos(a) * r, u * r, q * Math.sin(a) * r);
      setCol(s, i, VIOLET, 0.9);
    } else {
      const a = rand() * Math.PI * 2;
      const r = (2.2 + rand() * 2.2) * k;
      const x = Math.cos(a) * r;
      const zz = Math.sin(a) * r;
      setPos(s, i, x * Math.cos(0.25) - zz * 0.05, zz * Math.cos(tilt) * 0.5 + (rand() - 0.5) * 0.05, zz * Math.sin(tilt) * 0.5);
      setCol(s, i, palette(rand()), r < 3.2 * k ? 1 : 0.55);
    }
  }
  return s;
}

/** Award, part one: the run-up and the leap, a stream along a jump arc. */
export function arc(n: number, l: Layout): Shape {
  const s = make(n);
  const rand = rng(71);
  const x0 = -l.viewW * 0.45;
  const x1 = l.mobile ? 0 : l.viewW * 0.22;
  for (let i = 0; i < n; i++) {
    const t = rand();
    const x = x0 + (x1 - x0) * t;
    const y = -2 + 4.6 * 4 * t * (1 - t) * (t < 0.35 ? t / 0.35 : 1);
    const spread = 0.18 + (1 - t) * 0.1;
    setPos(s, i, x + (rand() - 0.5) * spread, y + (rand() - 0.5) * spread, (rand() - 0.5) * spread);
    setCol(s, i, mix(ACID, GOLD, t), 1);
  }
  return s;
}

/** Award, part two: the gold medal on its ribbon. */
export function medal(n: number, l: Layout): Shape {
  const s = make(n);
  const rand = rng(79);
  const k = l.mobile ? 0.75 : 1;
  const cx = l.mobile ? 0 : l.viewW * 0.22;
  const cy = l.mobile ? l.viewH * 0.1 : -0.5;
  const R = 1.55 * k;
  for (let i = 0; i < n; i++) {
    const kind = rand();
    if (kind < 0.55) {
      const a = rand() * Math.PI * 2;
      const r = R * Math.sqrt(rand()) * 0.9;
      // raised star in the middle catches more light
      const star = Math.cos(5 * a) * 0.5 + 0.5;
      const lit = r < R * (0.35 + star * 0.22);
      setPos(s, i, cx + Math.cos(a) * r, cy + Math.sin(a) * r, lit ? 0.12 : 0);
      setCol(s, i, lit ? GOLD_LIGHT : GOLD, lit ? 1.1 : 0.75);
    } else if (kind < 0.72) {
      const a = rand() * Math.PI * 2;
      const r = R * (0.92 + rand() * 0.1);
      setPos(s, i, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.05);
      setCol(s, i, GOLD_LIGHT, 1.1);
    } else {
      // ribbon: two straps from the top of the medal up and out
      const side = rand() < 0.5 ? -1 : 1;
      const t = rand();
      const w = (rand() - 0.5) * 0.55 * k;
      const x = cx + side * (0.35 * k + t * 0.9 * k) + w;
      const y = cy + R * 0.85 + t * 3 * k;
      setPos(s, i, x, y, -0.1 - t * 0.2);
      setCol(s, i, side < 0 ? ACID : VIOLET, 0.85);
    }
  }
  return s;
}

/** Contact: a spiral portal, updated every frame so it swirls inward. */
export function portalBase(n: number): { r: Float32Array; a: Float32Array; col: Float32Array } {
  const rand = rng(83);
  const r = new Float32Array(n);
  const a = new Float32Array(n);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    r[i] = 0.15 + Math.pow(rand(), 0.7) * 5.5;
    const arm = Math.floor(rand() * 3);
    a[i] = arm * ((Math.PI * 2) / 3) + r[i] * 0.9 + (rand() - 0.5) * 0.6;
    const c = r[i] < 1.2 ? WHITE : r[i] < 2.6 ? ACID : VIOLET;
    const k = r[i] < 1.2 ? 1 : 0.9;
    col[i * 3] = c[0] * k;
    col[i * 3 + 1] = c[1] * k;
    col[i * 3 + 2] = c[2] * k;
  }
  return { r, a, col };
}
export function portal(out: Shape, base: ReturnType<typeof portalBase>, time: number, l: Layout) {
  const n = base.r.length;
  const k = l.mobile ? 0.7 : 1;
  const tilt = 0.45;
  for (let i = 0; i < n; i++) {
    const r = base.r[i];
    const a = base.a[i] + time * (0.9 / (0.6 + r));
    const x = Math.cos(a) * r * k;
    const y = Math.sin(a) * r * k;
    const p = i * 3;
    out.pos[p] = x;
    out.pos[p + 1] = y * Math.cos(tilt);
    out.pos[p + 2] = y * Math.sin(tilt) - 1.5 - 0.6 / (0.3 + r);
  }
  out.col.set(base.col);
}
