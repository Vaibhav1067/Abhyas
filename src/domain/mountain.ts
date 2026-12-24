/**
 * The climb as a mountain of stacked paper sheets: shapes only, no drawing. On the ground 1 is about
 * the width from the middle to the foot, y points up. Angle 0 is to the right, a quarter turn faces
 * you. Everything is built once; turning it is up to whoever draws it.
 */

const TAU = Math.PI * 2;
const FRONT = TAU / 4;
export const SHEETS = 14;
/** how thick one sheet is */
export const SHEET = 0.078;

type Hill = {
  x: number;
  z: number;
  radius: number;
  sheets: number;
  /** angles its ridges run down at */
  ridges: number[];
  seed: number;
};
/** the summit, and two lower shoulders behind it that show it turning */
const HILLS: Hill[] = [
  { x: 0, z: 0, radius: 0.84, sheets: SHEETS, ridges: [0.35, 2.75, 4.6], seed: 0 },
  { x: -0.5, z: -0.38, radius: 0.46, sheets: 8, ridges: [2.6, 4.2], seed: 2.1 },
  { x: 0.52, z: -0.28, radius: 0.4, sheets: 5, ridges: [5.4, 0.4], seed: 4.4 },
];

/** Distance from a hill's middle to the edge of its sheet `i`, in the direction `a`. */
function edge({ radius, sheets, ridges, seed }: Hill, i: number, a: number): number {
  const t = i / sheets;
  const slope = 0.055 + 0.945 * Math.pow(1 - t, 1.2);
  let ridge = 0;
  for (const at of ridges) {
    const d = Math.atan2(Math.sin(a - at), Math.cos(a - at));
    ridge += 0.2 * Math.exp(-(d * d) / 0.1);
  }
  const cut =
    0.07 * Math.sin(a * 3 + seed + t * 2.2) +
    0.045 * Math.sin(a * 5 + seed * 2 - t * 3.1) +
    0.02 * Math.sin(a * 9 + seed * 3 + t * 5);
  return radius * slope * (0.94 + ridge * (1 - t * 0.6) + cut);
}

const inside = (h: Hill, i: number, x: number, z: number) =>
  i < h.sheets && Math.hypot(x - h.x, z - h.z) < edge(h, i, Math.atan2(z - h.z, x - h.x));

/** One hill's part of a sheet: a star around (x, z), so a triangle fan fills it. */
export type Outline = {
  x: number;
  z: number;
  xs: number[];
  zs: number[];
  /** the side from point k to the next one is not (wholly) inside a neighbour */
  open: boolean[];
  /** nor does it end in one: it can be drawn as an edge */
  clear: boolean[];
};

/** Every level's outlines, lowest first. Hills that meet on a level are one sheet. */
export const LEVELS: Outline[][] = Array.from({ length: SHEETS }, (_, i) =>
  HILLS.filter((h) => i < h.sheets).map((h) => {
    // small sheets need fewer cuts to look round
    const n = Math.max(14, Math.min(46, Math.round(edge(h, i, 0) * 58)));
    const points = Array.from({ length: n }, (_u, k) => {
      const a = (k / n) * TAU;
      const r = edge(h, i, a);
      return [h.x + Math.cos(a) * r, h.z + Math.sin(a) * r];
    });
    const hidden = points.map(([x, z]) => HILLS.some((o) => o !== h && inside(o, i, x, z)));
    return {
      x: h.x,
      z: h.z,
      xs: points.map((q) => q[0]),
      zs: points.map((q) => q[1]),
      open: points.map((_q, k) => !(hidden[k] && hidden[(k + 1) % n])),
      clear: points.map((_q, k) => !hidden[k] && !hidden[(k + 1) % n]),
    };
  }),
);

export type Trail = {
  xs: number[];
  ys: number[];
  zs: number[];
  /** the sheet each point is drawn on */
  on: number[];
  /** how far the mountain turns to bring that point to the front */
  turns: number[];
  /** first and last point on each sheet */
  spans: [number, number][];
};

/** share of a sheet's stretch spent stepping up to the next one */
const STEP = 0.14;

/** Middle of the ledge a sheet leaves uncovered in the direction `a`; the top sheet's is its middle. */
const ledge = (h: Hill, i: number, a: number) =>
  i >= h.sheets - 1 ? 0 : (edge(h, i, a) + edge(h, i + 1, a)) / 2;

/** The way up: switchbacks across the front, from the foot to the flag, in evenly spaced points. */
function buildTrail(count: number): Trail {
  const main = HILLS[0];
  const fine: { x: number; y: number; z: number; turn: number; on: number }[] = [];
  const PER_SHEET = 60;
  for (let n = 0; n <= SHEETS * PER_SHEET; n++) {
    const p = n / (SHEETS * PER_SHEET);
    const i = Math.min(SHEETS - 1, Math.floor(p * SHEETS));
    const turn = (1.25 - 0.35 * p) * Math.cos(p * Math.PI * 3.5);
    const a = FRONT + turn;
    const up = i < SHEETS - 1 ? Math.max(0, (p * SHEETS - i - (1 - STEP)) / STEP) : 0;
    const r = ledge(main, i, a) * (1 - up) + ledge(main, i + 1, a) * up;
    fine.push({
      x: Math.cos(a) * r,
      y: (i + 1 + up) * SHEET,
      z: Math.sin(a) * r,
      turn,
      on: up > 0 ? i + 1 : i,
    });
  }
  const far = [0];
  for (let n = 1; n < fine.length; n++) {
    const [p, q] = [fine[n - 1], fine[n]];
    far.push(far[n - 1] + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z));
  }
  const total = far[far.length - 1];
  const t: Trail = { xs: [], ys: [], zs: [], on: [], turns: [], spans: [] };
  let n = 0;
  for (let k = 0; k < count; k++) {
    const d = (k / (count - 1)) * total;
    while (n < fine.length - 2 && far[n + 1] < d) n++;
    const f = Math.min(1, (d - far[n]) / Math.max(1e-6, far[n + 1] - far[n]));
    const [p, q] = [fine[n], fine[n + 1]];
    t.xs.push(p.x + (q.x - p.x) * f);
    t.ys.push(p.y + (q.y - p.y) * f);
    t.zs.push(p.z + (q.z - p.z) * f);
    t.turns.push(q.turn);
    t.on.push(q.on);
  }
  for (let i = 0; i < SHEETS; i++) t.spans.push([t.on.indexOf(i), t.on.lastIndexOf(i)]);
  return t;
}
export const TRAIL_POINTS = 150;
export const TRAIL = buildTrail(TRAIL_POINTS);

/** How much of sheet `i` is climbed (0–1) at `p` of the way up: every sheet is an equal share. */
export function climbed(i: number, p: number): number {
  'worklet';
  return Math.min(1, Math.max(0, p * SHEETS - i));
}

/** Where on the trail (a point, and part of the way to the next) the climber is at `p`. */
export function climberAt({ spans }: Pick<Trail, 'spans'>, p: number): number {
  'worklet';
  const up = Math.min(1, Math.max(0, p)) * SHEETS;
  const i = Math.min(SHEETS - 1, Math.floor(up));
  const [from, to] = spans[i];
  // the last sheet ends at the flag, the others where the next one starts
  return from + (up - i) * ((i === SHEETS - 1 ? to : to + 1) - from);
}

export type Tree = {
  x: number;
  z: number;
  size: number;
  /** 0–1 of its sheet: when it comes up */ from: number;
};

/** Trees on each sheet's ledge, clear of the trail and of the hills above. Index 0 is the ground. */
export const TREES: Tree[][] = Array.from({ length: SHEETS - 2 }, (_, level) => {
  const i = level - 1;
  const trees: Tree[] = [];
  const near = (x: number, z: number) =>
    i >= 0 &&
    TRAIL.on.some((on, k) => on === i && Math.hypot(TRAIL.xs[k] - x, TRAIL.zs[k] - z) < 0.07);
  for (let k = 0; k < 15 - level; k++) {
    // the golden angle never lines two sheets' trees up
    const a = (k + level * 3.7) * 2.39996;
    const h = HILLS[k % 5 === 4 ? 1 : k % 7 === 6 ? 2 : 0];
    if (i >= h.sheets - 1) continue;
    const r = i < 0 ? edge(h, 0, a) + 0.06 + 0.05 * (k % 3) : ledge(h, i, a);
    const [x, z] = [h.x + Math.cos(a) * r, h.z + Math.sin(a) * r];
    if (near(x, z) || HILLS.some((o) => inside(o, i + 1, x, z))) continue;
    trees.push({ x, z, size: 0.075 + 0.02 * ((k * 7) % 4), from: ((k * 5) % 9) / 10 });
  }
  return trees;
});

/** Tents stand a quarter, half and three quarters of the way up. */
export const CAMPS = [0.25, 0.5, 0.75];
