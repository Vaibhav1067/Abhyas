import type { SkPathBuilder } from '@shopify/react-native-skia';

/** The canvas overhangs the tile so the blur never eats the liquid's sides and bottom. */
export const BLEED = 24;
const SEGMENTS = 28;
/** blobs never float into the tile's label row */
const LABEL_ZONE = 34;

/** The surface at one moment, in canvas px. */
export type Surface = {
  time: number;
  /** resting height */
  base: number;
  /** px it rises from the middle to one side */
  lean: number;
  /** canvas width */
  W: number;
  /** 0–1: rings running out from where something falls in, at `x0` */
  stir: number;
  x0: number;
  /** px it is pushed down at `x0`, under a heap of powder */
  dip?: number;
  /** 0–1: blobs near `x0` stay under, clear of what falls there */
  calm?: number;
};

const clamp = (x: number) => {
  'worklet';
  return Math.min(1, Math.max(0, x));
};

/** Height of the liquid's surface at `x`. */
export function surfaceY(x: number, { time, base, lean, W, stir, x0, dip = 0 }: Surface): number {
  'worklet';
  const u = x / W - 0.5;
  const d = Math.abs(x - x0);
  return (
    base -
    lean * u * 2 +
    (2.5 + 1.5 * Math.sin(time * 0.7)) * Math.sin(x * 0.045 + time * 1.6) +
    1.4 * Math.sin(x * 0.11 - time * 2.3) +
    stir * 5 * Math.exp(-d / 44) * Math.cos(d * 0.15 - time * 14) +
    dip * Math.exp((-d * d) / 900)
  );
}

export function addBody(b: SkPathBuilder, s: Surface, H: number) {
  'worklet';
  b.moveTo(0, H);
  for (let i = 0; i <= SEGMENTS; i++) {
    const x = (i / SEGMENTS) * s.W;
    b.lineTo(x, surfaceY(x, s));
  }
  b.lineTo(s.W, H).close();
}

/** The surface alone, as a line. */
export function addSurface(b: SkPathBuilder, s: Surface) {
  'worklet';
  for (let i = 0; i <= SEGMENTS; i++) {
    const x = (i / SEGMENTS) * s.W;
    if (i === 0) b.moveTo(x, surfaceY(x, s));
    else b.lineTo(x, surfaceY(x, s));
  }
}

/** Lava-lamp blobs: rise out of the liquid, pinch off, float, sink back. */
export function addBlobs(b: SkPathBuilder, s: Surface, count: number, depth: number) {
  'worklet';
  const w = s.W - BLEED * 2;
  for (let i = 0; i < count; i++) {
    const r = w * (0.1 + 0.025 * i);
    const drift = w * 0.1 * Math.sin(s.time * 0.31 * (i + 1) + i * 2);
    const x = BLEED + w * ((i + 0.5) / count) + drift;
    const near = clamp(1.6 - Math.abs(x - s.x0) / 60) * (s.calm ?? 0);
    const rise = (0.5 + 0.5 * Math.sin(s.time * (0.38 + 0.11 * i) + i * 2.4)) * (1 - near);
    const y = Math.max(
      BLEED + r + LABEL_ZONE,
      s.base + depth * 0.45 - (depth * 0.45 + r * 2.6) * rise,
    );
    if (depth > r) b.addCircle(x, y, r);
  }
}

/** 0–1 of the way down after `t` (0–1) of falling: slow to start */
const fallen = (t: number) => {
  'worklet';
  return clamp(t) * (0.35 + 0.65 * clamp(t));
};

/** Share of a pour after which its head meets the liquid. */
export const POUR_HITS = 0.2;
const POUR_STOPS = 0.7;

/** How much the falling stream stirs the surface at `q` (0–1) of a pour. */
export function pourStir(q: number): number {
  'worklet';
  return clamp((q - POUR_HITS) / 0.08) * clamp((1 - q) / 0.14);
}

/** A stream from above the tile at `q` (0–1) of a pour, `width` px wide, and what it throws up. */
export function addStream(b: SkPathBuilder, s: Surface, q: number, width: number) {
  'worklet';
  if (q <= 0 || q >= 1) return;
  const end = surfaceY(s.x0, s) + 10;
  const head = end * fallen(q / POUR_HITS);
  const tail = end * fallen((q - POUR_STOPS) / (1 - POUR_STOPS)) - 12;
  const sway = (y: number) => s.x0 + 2.4 * Math.sin(y * 0.05 - s.time * 10);
  const N = 10;
  const half = (i: number) => (width / 2) * (1 - 0.18 * Math.sin((Math.PI * i) / N));
  const y = (i: number) => tail + ((head - tail) * i) / N;
  // down its right side and up its left: wound against the body, it would cut a hole into it
  b.moveTo(sway(tail) + half(0), tail);
  for (let i = 1; i <= N; i++) b.lineTo(sway(y(i)) + half(i), y(i));
  for (let i = N; i >= 0; i--) b.lineTo(sway(y(i)) - half(i), y(i));
  b.close();
  b.addCircle(sway(head), head, width * 0.62);
  b.addCircle(sway(tail), tail, width * 0.5);
  const splash = pourStir(q);
  for (let k = 0; k < 3; k++) {
    const age = (s.time * 1.6 + k * 0.37) % 1;
    const x = s.x0 + (k - 1) * 15 + (k - 1.2) * 26 * age;
    b.addCircle(x, end - 10 - 30 * Math.sin(Math.PI * age), 10.5 * splash * (1 - 0.35 * age));
  }
}

/** A drop at `q` (0–1) of its second: it swells at the top edge, lets go and lands at the end. */
export function addDrop(b: SkPathBuilder, s: Surface, q: number) {
  'worklet';
  if (q >= 1) return;
  const swell = clamp(q / 0.45);
  const fall = clamp((q - 0.45) / 0.55);
  const from = BLEED - 6 + 10 * swell;
  const y = from + (surfaceY(s.x0, s) - from) * fall * fall;
  const r = 12.5 * Math.sqrt(swell);
  b.addCircle(s.x0, y, r);
  // it stretches as it gets faster
  if (fall > 0) b.addCircle(s.x0, y - 13 * fall, r * 0.82);
}
