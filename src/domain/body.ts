import type { Muscle } from './exercises';

/**
 * A human figure as dots on its skin, each with the muscle under it, so it can turn.
 * Units: 100 from the soles to the top of the head; x to its left, y up, z to the front.
 */

/** [height, middle x, middle z, half width, half depth] from the bottom up */
type Ring = readonly [number, number, number, number, number];

type Limb = {
  rings: readonly Ring[];
  /** also on the other side */
  pair: boolean;
  /** muscle at a height and an angle from the front (0) round to the back (180) */
  muscle: (y: number, angle: number) => Muscle | null;
  /** how far a muscle stands out there */
  swell?: (y: number, angle: number) => number;
  /** a groove inside a muscle: down the middle, across the stomach */
  groove?: (y: number, angle: number) => boolean;
};

const bump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));

const LIMBS: readonly Limb[] = [
  {
    // head and neck
    pair: false,
    rings: [
      [83, 0, -0.6, 3.1, 3.1],
      [87, 0, -0.3, 2.8, 3.1],
      [88.4, 0, 0.5, 3.2, 4.2],
      [91, 0, 0.5, 4.1, 5],
      [94.5, 0, 0.2, 4.6, 5.5],
      [97.5, 0, 0, 3.9, 4.7],
      [99.2, 0, -0.1, 2.4, 3],
      [100, 0, -0.1, 0.8, 1],
    ],
    muscle: () => null,
  },
  {
    // torso
    pair: false,
    rings: [
      [46.5, 0, -0.2, 3.5, 4.4],
      [48.5, 0, -0.3, 7.6, 5.6],
      [51, 0, -0.4, 9, 6],
      [54, 0, -0.3, 8.8, 5.7],
      [57.5, 0, 0, 7.8, 5],
      [61, 0, 0.2, 7.3, 4.6],
      [65, 0, 0.2, 8.2, 5],
      [70, 0, 0, 10.6, 5.8],
      [75, 0, -0.1, 12.2, 6.1],
      [78.5, 0, -0.3, 12, 5.5],
      [81, 0, -0.6, 9, 4.4],
      [83, 0, -0.8, 5.6, 3.4],
      [84.5, 0, -0.8, 3.3, 3],
    ],
    muscle: (y, a) => {
      if (a >= 98) return y < 56.5 ? 'glutes' : 'back';
      if (y >= 71 && y < 80.4) return a < 78 ? 'chest' : 'back';
      return y >= 53 && y < 71 ? 'core' : null;
    },
    swell: (y, a) =>
      1.5 * bump(a, 36, 24) * bump(y, 74.8, 3.4) +
      2 * bump(a, 148, 24) * bump(y, 51.5, 4) +
      0.9 * bump(a, 118, 26) * bump(y, 72, 6) -
      0.7 * bump(a, 180, 9) * bump(y, 69, 12),
    groove: (y, a) =>
      (y > 54 && y < 80.4 && (a < 7 || a > 172)) ||
      (a < 40 && [58.4, 62.6, 66.8].some((at) => Math.abs(y - at) < 0.9)),
  },
  {
    // shoulder
    pair: true,
    rings: [
      [72.8, 15.4, -0.1, 2.7, 2.9],
      [74.6, 15.3, -0.1, 3.7, 3.9],
      [77.2, 14.7, -0.2, 4.4, 4.5],
      [79.8, 13.7, -0.3, 3.9, 3.9],
      [81.5, 12.5, -0.4, 2.3, 2.4],
      [82.2, 11.9, -0.4, 0.8, 0.9],
    ],
    muscle: () => 'shoulders',
  },
  {
    // upper arm
    pair: true,
    rings: [
      [61.5, 18.6, 0, 2.5, 2.6],
      [64, 18.1, 0, 2.8, 2.9],
      [69, 17, 0, 3.3, 3.5],
      [75, 15.7, 0, 3.2, 3.4],
    ],
    muscle: (_y, a) => (a < 88 ? 'biceps' : 'triceps'),
    swell: (y, a) =>
      0.7 * bump(a, 0, 50) * bump(y, 68, 4) + 0.7 * bump(a, 170, 50) * bump(y, 70, 4),
  },
  {
    // forearm
    pair: true,
    rings: [
      [47.5, 21.2, 2.6, 1.5, 1.6],
      [50, 20.8, 2.2, 1.7, 1.8],
      [55, 20, 1.3, 2.4, 2.5],
      [58.5, 19.2, 0.5, 3, 2.9],
      [61.5, 18.6, 0, 2.5, 2.6],
    ],
    muscle: () => 'forearms',
  },
  {
    // hand
    pair: true,
    rings: [
      [39.4, 21.8, 4, 0.6, 0.9],
      [41, 21.8, 3.9, 1.2, 1.9],
      [44, 21.7, 3.5, 1.6, 2.4],
      [47.5, 21.2, 2.6, 1.5, 1.6],
    ],
    muscle: () => null,
  },
  {
    // thigh
    pair: true,
    rings: [
      [27, 6.4, 0.2, 2.9, 3.3],
      [30, 6.4, 0.2, 3.2, 3.6],
      [36, 6.1, 0.2, 4.1, 4.7],
      [42, 5.7, 0, 4.7, 5.4],
      [47, 5.2, -0.2, 4.7, 5.8],
      [50, 5, -0.2, 4.4, 5.7],
    ],
    muscle: (y, a) => (a < 96 ? 'quads' : y > 47 ? 'glutes' : 'hamstrings'),
    swell: (y, a) =>
      0.7 * bump(a, 20, 50) * bump(y, 38, 7) + 0.5 * bump(a, 180, 50) * bump(y, 38, 6),
  },
  {
    // lower leg
    pair: true,
    rings: [
      [4, 6.9, -0.9, 1.8, 2.1],
      [8, 6.8, -0.8, 1.7, 1.9],
      [14, 6.7, -0.6, 2.4, 2.6],
      [19.5, 6.6, -0.4, 3.2, 3.3],
      [24, 6.5, -0.1, 2.9, 3.1],
      [27, 6.4, 0.2, 2.9, 3.3],
    ],
    muscle: (y, a) => (a > 62 && y > 9 && y < 25.5 ? 'calves' : null),
    swell: (y, a) => 1.3 * bump(a, 180, 60) * bump(y, 19.5, 4),
  },
  {
    // foot
    pair: true,
    rings: [
      [0, 7.7, 1.9, 2.3, 5.2],
      [1.6, 7.6, 1.7, 2.3, 5],
      [3, 7.3, 0.6, 2.1, 3.6],
      [4.4, 6.9, -0.8, 1.8, 2.2],
    ],
    muscle: () => null,
  },
];

/** What a dot lies on when it is no muscle. */
export const [SKIN, HEART] = [-1, -2];

export type BodyDots = {
  /** rows of dots from the head down */
  rows: number;
  /** per dot, slice by slice */
  n: number;
  x: number[];
  z: number[];
  /** outward normal, seen from above */
  nx: number[];
  nz: number[];
  /** light from above on it; less in a groove between two muscles */
  shade: number[];
  /** index into `names`, or SKIN or HEART */
  muscle: number[];
  /** distance from the heart, whole units */
  far: number[];
  /** one limb at one row: an ellipse that hides what is behind it, and its dots [from, to) */
  slices: Slice[];
  /** middle, spread and mean normal of every muscle on either side: where it glows */
  glows: { muscle: number; at: Vec; spread: Vec; nx: number; nz: number }[];
};
type Vec = { x: number; y: number; z: number };
type Slice = {
  row: number;
  x: number;
  z: number;
  rx: number;
  rz: number;
  from: number;
  to: number;
  /** the others in its row */
  beside: number[];
};

/** Height of each row's middle, in units. */
export const rowY = (row: number, rows: number) => {
  'worklet';
  return 100 - ((row + 0.5) * 100) / rows;
};

const heart = { x: 2.6, y: 74.5, z: 6, r: 2.7 };

function ringAt(rings: readonly Ring[], y: number): Omit<Ring, 0> | null {
  const i = rings.findIndex((r) => r[0] >= y);
  if (i < 0 || (i === 0 && rings[0][0] > y)) return null;
  if (i === 0) return rings[0];
  const [a, b] = [rings[i - 1], rings[i]];
  const t = (y - a[0]) / (b[0] - a[0]);
  return a.map((v, k) => v + (b[k] - v) * t) as unknown as Ring;
}

/** The figure in `rows` rows of dots, `names` telling which index each muscle gets. */
export function bodyDots(rows: number, names: readonly Muscle[]): BodyDots {
  const pitch = 100 / rows;
  const d: BodyDots = {
    rows,
    n: 0,
    x: [],
    z: [],
    nx: [],
    nz: [],
    shade: [],
    muscle: [],
    far: [],
    slices: [],
    glows: [],
  };
  const ys: number[] = [];
  const drafts: { limb: Limb; side: number; slice: number; y: number; ring: Ring }[] = [];
  for (let row = 0; row < rows; row++) {
    const y = rowY(row, rows);
    for (const limb of LIMBS) {
      const ring = ringAt(limb.rings, y) as Ring | null;
      if (!ring) continue;
      for (const side of limb.pair ? [1, -1] : [1]) {
        drafts.push({ limb, side, slice: d.slices.length, y, ring });
        const [x, z, rx, rz] = [ring[1] * side, ring[2], ring[3], ring[4]];
        d.slices.push({ row, x, z, rx, rz, from: 0, to: 0, beside: [] });
      }
    }
  }
  d.slices.forEach((s, i) => {
    s.beside = d.slices.flatMap((o, k) => (o.row === s.row && k !== i ? [k] : []));
  });
  const STEPS = 120;
  for (const { limb, side, slice, y, ring } of drafts) {
    const [, cx, cz, rx, rz] = ring;
    const { row, beside } = d.slices[slice];
    d.slices[slice].from = d.n;
    // the outline of this slice, muscles standing out, then dots evenly along it
    const at = (k: number) => {
      const t = (k / STEPS) * 2 * Math.PI;
      const angle = (Math.abs(k <= STEPS / 2 ? t : t - 2 * Math.PI) * 180) / Math.PI;
      const out = limb.swell?.(y, angle) ?? 0;
      return { x: (rx + out) * Math.sin(t), z: (rz + out) * Math.cos(t), angle };
    };
    const pts = Array.from({ length: STEPS + 1 }, (_, k) => at(k));
    const along = [0];
    for (let k = 1; k <= STEPS; k++) {
      along.push(along[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
    }
    const count = Math.max(3, Math.round(along[STEPS] / pitch));
    // narrower above than below leans the skin upwards
    const above = ringAt(limb.rings, y + 1) ?? ring;
    const below = ringAt(limb.rings, y - 1) ?? ring;
    const [leanX, leanZ] = [3, 4].map((k) => ((below as Ring)[k] - (above as Ring)[k]) / 2);
    for (let i = 0; i < count; i++) {
      const want = ((i + (row % 2 ? 0.5 : 0)) / count) * along[STEPS];
      let k = 1;
      while (along[k] < want) k++;
      const f = (want - along[k - 1]) / (along[k] - along[k - 1]);
      const [p, q] = [pts[k - 1], pts[k]];
      const [px, pz] = [p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f];
      const [x, z] = [(cx + px) * side, cz + pz];
      // skin inside another limb is not skin
      const buried = beside.some((o) => {
        const s = d.slices[o];
        return ((x - s.x) / s.rx) ** 2 + ((z - s.z) / s.rz) ** 2 < 0.94;
      });
      if (buried) continue;
      const [ax, az] = [(px / rx ** 2) * side, pz / rz ** 2];
      const flat = Math.hypot(ax, az);
      const lean = leanX * (ax / flat) ** 2 + leanZ * (az / flat) ** 2;
      const long = Math.hypot(1, lean);
      const name = limb.muscle(y, p.angle);
      const far = Math.hypot(x - heart.x, y - heart.y, z - heart.z);
      d.x.push(x);
      d.z.push(z);
      d.nx.push(ax / flat / long);
      d.nz.push(az / flat / long);
      ys.push(y);
      const other = (dy: number, da: number) =>
        limb.muscle(y + dy, Math.min(180, Math.max(0, p.angle + da))) !== name;
      const apart = (pitch / along[STEPS]) * 360 * 0.55;
      d.muscle.push(far < heart.r ? HEART : name ? names.indexOf(name) : SKIN);
      const groove = limb.groove?.(y, p.angle) || other(-pitch * 0.6, 0) || other(0, apart);
      d.shade.push((lean / long) * 0.5 - (groove ? 0.55 : 0));
      d.far.push(Math.round(far));
      d.n++;
    }
    d.slices[slice].to = d.n;
  }
  for (let muscle = 0; muscle < names.length; muscle++) {
    for (const side of [1, -1]) {
      const mine = d.x.flatMap((x, i) => (d.muscle[i] === muscle && x * side > 0 ? [i] : []));
      const mean = (of: number[]) => mine.reduce((sum, i) => sum + of[i], 0) / mine.length;
      const spread = (of: number[]) =>
        Math.sqrt(mine.reduce((sum, i) => sum + (of[i] - mean(of)) ** 2, 0) / mine.length);
      d.glows.push({
        muscle,
        at: { x: mean(d.x), y: mean(ys), z: mean(d.z) },
        spread: { x: spread(d.x), y: spread(ys), z: spread(d.z) },
        nx: mean(d.nx),
        nz: mean(d.nz),
      });
    }
  }
  return d;
}

/** The muscle under a point of the figure (units, seen after a turn), SKIN for none. */
export function muscleAt(d: BodyDots, turn: number, x: number, y: number): number {
  'worklet';
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  let [found, nearest] = [SKIN, -Infinity];
  for (const s of d.slices) {
    const dy = rowY(s.row, d.rows) - y;
    for (let i = s.from; i < s.to; i++) {
      // a finger covers a few dots: of those, the one closest to the eye
      const z = d.z[i] * cos - d.x[i] * sin;
      if (z > nearest && Math.hypot(d.x[i] * cos + d.z[i] * sin - x, dy) < 3.2) {
        [found, nearest] = [Math.max(SKIN, d.muscle[i]), z];
      }
    }
  }
  return found;
}
