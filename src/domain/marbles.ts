/** Marbles rolling in a tile: a few round bodies in a box with round bottom corners, y down, px. */

export type Marbles = {
  r: number;
  xs: number[];
  ys: number[];
  vx: number[];
  vy: number[];
  /** how far each has rolled, radians */
  turn: number[];
  /** seconds they have all been lying still */
  still: number;
};

export type Box = {
  w: number;
  h: number;
  /** nothing rolls above this: the tile's label is there */
  top: number;
  /** radius of the two bottom corners */
  corner: number;
};

/** px/s² at a full g: slow enough to watch */
const PULL = 1900;
const BOUNCE = 0.34;
/** slower hits than this (px/s) end in a stop, not a bounce */
const THUD = 90;
const REST = 9;
const AIR = 0.9;
const STEPS = 2;
const PASSES = 4;

/**
 * As big as looks good for so many in the box: they fill a bit under half of it. Up to three in a row
 * keep half a marble's room, or they wedge between the walls and never roll.
 */
export function marbleRadius(n: number, { w, h, top }: Box): number {
  const r = Math.sqrt((0.42 * w * (h - top)) / (Math.max(1, n) * Math.PI));
  const row = w / (2 * Math.min(Math.max(1, n), 3) + 1);
  return Math.round(Math.min(33, row, (h - top) / 2 - 2, Math.max(12, r)));
}

/** Hung up under the label in rows, ready to drop. */
export function dropIn(n: number, box: Box): Marbles {
  const r = marbleRadius(n, box);
  const columns = Math.max(1, Math.floor((box.w - 8) / (r * 2 + 2)));
  const m: Marbles = { r, xs: [], ys: [], vx: [], vy: [], turn: [], still: 0 };
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / columns);
    // every other row a little aside, or they would land in towers
    m.xs.push(4 + r + (i % columns) * (r * 2 + 2) + (row % 2) * 3);
    m.ys.push(box.top + r + row * (r * 2 + 1));
    m.vx.push(((i * 37) % 11) * 8 - 40);
    m.vy.push(0);
    m.turn.push(0);
  }
  return m;
}

/** Moves them on by `dt` seconds under gravity (gx, gy), in g. Changes `m`. */
export function roll(m: Marbles, box: Box, gx: number, gy: number, dt: number): void {
  'worklet';
  const { r, xs, ys, vx, vy, turn } = m;
  const n = xs.length;
  const t = dt / STEPS;
  const drag = Math.exp(-AIR * t);
  // they roll on whatever is below: across the way things fall
  const g = Math.max(0.2, Math.hypot(gx, gy));
  const [ax, ay] = [gy / g, -gx / g];
  const inner = box.corner - r;
  let fastest = 0;
  for (let s = 0; s < STEPS; s++) {
    const [px, py] = [xs.slice(), ys.slice()];
    const [bx, by] = [new Array<number>(n).fill(0), new Array<number>(n).fill(0)];
    for (let i = 0; i < n; i++) {
      vx[i] = (vx[i] + gx * PULL * t) * drag;
      vy[i] = (vy[i] + gy * PULL * t) * drag;
      xs[i] += vx[i] * t;
      ys[i] += vy[i] * t;
    }
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = xs[j] - xs[i];
          const dy = ys[j] - ys[i];
          const d = Math.hypot(dx, dy);
          if (d >= r * 2) continue;
          // two on the very same spot part sideways
          const [nx, ny] = d > 1e-6 ? [dx / d, dy / d] : [1, 0];
          const push = (r * 2 - d) / 2;
          xs[i] -= nx * push;
          ys[i] -= ny * push;
          xs[j] += nx * push;
          ys[j] += ny * push;
          const hit = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
          if (pass === 0 && hit > THUD) {
            const back = (hit * BOUNCE) / 2;
            bx[i] -= nx * back;
            by[i] -= ny * back;
            bx[j] += nx * back;
            by[j] += ny * back;
          }
        }
      }
      for (let i = 0; i < n; i++) {
        const wall = (nx: number, ny: number, deep: number) => {
          if (deep <= 0) return;
          xs[i] += nx * deep;
          ys[i] += ny * deep;
          const hit = -(vx[i] * nx + vy[i] * ny);
          if (pass === 0 && hit > THUD) {
            bx[i] += nx * hit * BOUNCE;
            by[i] += ny * hit * BOUNCE;
          }
        };
        wall(1, 0, r - xs[i]);
        wall(-1, 0, xs[i] - (box.w - r));
        wall(0, 1, box.top + r - ys[i]);
        wall(0, -1, ys[i] - (box.h - r));
        if (inner > 0 && ys[i] > box.h - box.corner) {
          const cx = xs[i] < box.w / 2 ? box.corner : box.w - box.corner;
          const dx = xs[i] - cx;
          const dy = ys[i] - (box.h - box.corner);
          const d = Math.hypot(dx, dy);
          if ((cx === box.corner ? dx < 0 : dx > 0) && d > inner) wall(-dx / d, -dy / d, d - inner);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      vx[i] = (xs[i] - px[i]) / t + bx[i];
      vy[i] = (ys[i] - py[i]) / t + by[i];
      turn[i] += ((vx[i] * ax + vy[i] * ay) * t) / r;
      fastest = Math.max(fastest, Math.abs(vx[i]), Math.abs(vy[i]));
    }
  }
  m.still = fastest < REST ? m.still + dt : 0;
}

/** Where they end up when nobody watches them fall. */
export function settled(n: number, box: Box): Marbles {
  const m = dropIn(n, box);
  for (let i = 0; i < 400 && m.still < 0.3; i++) roll(m, box, 0, 1, 1 / 60);
  return m;
}
