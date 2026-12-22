/**
 * Geometry of the home-screen widgets: they are still bitmaps drawn from SVG strings, so waves, dot
 * rings and trails are worked out here from the widget's size. Pure: no React, no DB.
 */

export type Pt = { x: number; y: number };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Progress as 0–1; no goal (0) is no progress, like the tiles in the app. */
export const share = (value: number, goal: number) => (goal > 0 ? clamp(value / goal, 0, 1) : 0);

// ─── numbers ─────────────────────────────────────────────────────────────────────────────────────

/** Doto is monospaced: 0.6 em a digit, pulled together by 0.06 em as in DotNumber. */
export const DOT_ADVANCE = 0.54;
/** Doto's own full stop reads as a plus, so it is drawn as one square pixel in this much room. */
export const DOT_POINT = 0.24;
/** height of a digit over the baseline, em */
export const DOT_CAP = 0.7;

/** Width of a Doto number, in em. */
export const dotWidth = (text: string) =>
  [...text].reduce((w, ch) => w + (ch === '.' ? DOT_POINT : DOT_ADVANCE), 0);

/** The largest Doto size that keeps a number inside a box. */
export const dotSize = (text: string, maxW: number, maxH: number) =>
  Math.min(maxW / dotWidth(text), maxH / DOT_CAP);

/** "1.5"; ten litres and more drop the decimal to stay narrow. */
export const litres = (ml: number) => {
  const l = ml / 1000;
  return l >= 10 ? String(Math.round(l)) : l.toFixed(1);
};

// ─── liquid ──────────────────────────────────────────────────────────────────────────────────────

export type Blob = {
  x: number;
  r: number;
  /** how far the surface is pulled up below it */ pull: number;
};

/** The y of a still liquid surface at x: two slow waves plus a hump under every rising blob. */
const surfaceY = (x: number, y: number, wave: number, blobs: readonly Blob[]) =>
  blobs.reduce(
    (sy, b) => sy - b.pull * Math.exp(-(((x - b.x) / (b.r * 1.1)) ** 2)),
    y + wave * Math.sin(x * 0.05 + 0.6) + wave * 0.45 * Math.sin(x * 0.117 + 2),
  );

/** The surface from edge to edge, as an SVG path; close it with `liquidPath` to fill below. */
export function surfacePath(
  x0: number,
  x1: number,
  y: number,
  wave: number,
  blobs: readonly Blob[] = [],
): string {
  const steps = Math.max(2, Math.ceil((x1 - x0) / 4));
  const pts = Array.from({ length: steps + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / steps;
    return `${r1(x)} ${r1(surfaceY(x, y, wave, blobs))}`;
  });
  return `M${pts.join('L')}`;
}

export const liquidPath = (surface: string, x0: number, x1: number, bottom: number) =>
  `${surface}L${r1(x1)} ${r1(bottom)}L${r1(x0)} ${r1(bottom)}Z`;

/**
 * Where the surface sits. The first drop already shows, and a full tank stops short of `top` so
 * its wave can still be seen; `null` = empty.
 */
export const levelY = (p: number, top: number, bottom: number) =>
  p > 0 ? bottom - (bottom - top) * clamp(p, 0.06, 1) : null;

// ─── dot rings ───────────────────────────────────────────────────────────────────────────────────

/** Dots evenly round a circle, clockwise from twelve o'clock, about `gap` apart. */
export function ringDots(cx: number, cy: number, r: number, gap: number): Pt[] {
  const n = Math.max(12, Math.round((2 * Math.PI * r) / gap));
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    return { x: r1(cx + r * Math.cos(a)), y: r1(cy + r * Math.sin(a)) };
  });
}

/** Any progress lights a dot; only the full goal lights them all. */
export const litDots = (p: number, n: number) =>
  p <= 0 ? 0 : p >= 1 ? n : clamp(Math.round(p * n), 1, n - 1);

// ─── the climb ───────────────────────────────────────────────────────────────────────────────────

/** Ridge and switchback trail, as fractions of the mountain's box; the trail ends on the peak. */
export const RIDGE: readonly Pt[] = [
  { x: 0, y: 0.9 },
  { x: 0.17, y: 0.62 },
  { x: 0.28, y: 0.73 },
  { x: 0.66, y: 0 },
  { x: 0.79, y: 0.3 },
  { x: 0.87, y: 0.2 },
  { x: 1, y: 0.46 },
];
const TRAIL: readonly Pt[] = [
  { x: 0.2, y: 0.84 },
  { x: 0.7, y: 0.75 },
  { x: 0.42, y: 0.58 },
  { x: 0.7, y: 0.46 },
  { x: 0.57, y: 0.29 },
  { x: 0.66, y: 0 },
];

/** The point `p` (0–1) of the way along a polyline, measured by length. */
export function along(pts: readonly Pt[], p: number): Pt {
  const lens = pts.slice(1).map((b, i) => Math.hypot(b.x - pts[i].x, b.y - pts[i].y));
  let left = clamp(p, 0, 1) * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i] && lens[i] > 0) {
      const f = left / lens[i];
      const [a, b] = [pts[i], pts[i + 1]];
      return { x: r1(a.x + (b.x - a.x) * f), y: r1(a.y + (b.y - a.y) * f) };
    }
    left -= lens[i];
  }
  const end = pts[pts.length - 1];
  return { x: r1(end.x), y: r1(end.y) };
}

export type Box = { x: number; y: number; w: number; h: number };
const into = (b: Box) => (p: Pt) => ({ x: r1(b.x + p.x * b.w), y: r1(b.y + p.y * b.h) });

/** The mountain inside `box`: its ridge, the trail as dots `gap` apart, and the climber's camp. */
export function climb(box: Box, solved: number, target: number, gap: number) {
  const trail = TRAIL.map(into(box));
  const length = trail
    .slice(1)
    .reduce((s, b, i) => s + Math.hypot(b.x - trail[i].x, b.y - trail[i].y), 0);
  const n = Math.max(2, Math.round(length / gap));
  const p = share(solved, target);
  return {
    ridge: RIDGE.map(into(box)),
    peak: trail[trail.length - 1],
    climber: along(trail, p),
    dots: Array.from({ length: n + 1 }, (_, i) => ({ ...along(trail, i / n), passed: i / n <= p })),
  };
}

// ─── grids ───────────────────────────────────────────────────────────────────────────────────────

/**
 * How many of `n` habits fit in a grid of at most `maxCols` × `maxRows`, spread evenly over the
 * rows. When they don't all fit, the last cell is kept for "+N more".
 */
export function fitGrid(n: number, maxCols: number, maxRows: number) {
  const c = Math.max(1, Math.floor(maxCols));
  const r = Math.max(1, Math.floor(maxRows));
  const rows = Math.min(r, Math.ceil(n / c));
  if (n > c * r) return { rows: r, cols: c, shown: c * r - 1, more: n - (c * r - 1) };
  return { rows, cols: Math.ceil(n / Math.max(1, rows)), shown: n, more: 0 };
}

/** Quick Pad cells for 1–4 tiles; with three, the first spans the whole width. */
export function padCells(n: number, box: Box, gap: number): Box[] {
  const rows = n <= 1 ? [n] : n === 2 ? [1, 1] : [n - 2, 2];
  const h = (box.h - gap * (rows.length - 1)) / rows.length;
  return rows.flatMap((cols, r) => {
    const w = (box.w - gap * (cols - 1)) / cols;
    return Array.from({ length: cols }, (_, i) => ({
      x: box.x + i * (w + gap),
      y: box.y + r * (h + gap),
      w,
      h,
    }));
  });
}
