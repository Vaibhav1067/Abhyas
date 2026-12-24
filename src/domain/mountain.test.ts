import {
  CAMPS,
  climbed,
  climberAt,
  LEVELS,
  SHEET,
  SHEETS,
  TRAIL,
  TRAIL_POINTS,
  TREES,
} from './mountain';

const { xs, ys, zs, on, spans, turns } = TRAIL;
const reach = (k: number) => Math.hypot(xs[k], zs[k]);
/** how far the summit's sheet `i` reaches in the direction of trail point `k` */
function rim(i: number, k: number) {
  const { xs: ox, zs: oz } = LEVELS[i][0];
  const a = Math.atan2(zs[k], xs[k]);
  const n = ox.length;
  const j = Math.round(((a + Math.PI * 2) / (Math.PI * 2)) * n) % n;
  return Math.hypot(ox[j], oz[j]);
}

it('stacks every sheet inside the one below, with a ledge to walk on', () => {
  for (let i = 1; i < SHEETS; i++) {
    const [below, above] = [LEVELS[i - 1][0], LEVELS[i][0]];
    const size = ({ xs: x, zs: z }: typeof below, turn: number) => {
      const j = Math.round(turn * x.length) % x.length;
      return Math.hypot(x[j], z[j]);
    };
    for (let t = 0; t < 1; t += 0.05) {
      expect(size(below, t) - size(above, t)).toBeGreaterThan(0.01);
    }
  }
});

it('runs a trail from the foot to the flag in even steps, never downhill', () => {
  expect(xs).toHaveLength(TRAIL_POINTS);
  expect(ys[0]).toBeCloseTo(SHEET);
  expect(ys[TRAIL_POINTS - 1]).toBeCloseTo(SHEETS * SHEET);
  expect(reach(TRAIL_POINTS - 1)).toBeCloseTo(0);
  const gaps = xs
    .slice(1)
    .map((x, k) => Math.hypot(x - xs[k], ys[k + 1] - ys[k], zs[k + 1] - zs[k]));
  const mean = gaps.reduce((a, b) => a + b) / gaps.length;
  for (const [k, gap] of gaps.entries()) {
    expect(gap).toBeLessThan(mean * 1.1);
    expect(ys[k + 1]).toBeGreaterThanOrEqual(ys[k] - 1e-9);
    expect(on[k + 1]).toBeGreaterThanOrEqual(on[k]);
  }
});

it('keeps the trail on the paper it is drawn on', () => {
  for (let k = 0; k < TRAIL_POINTS; k++) expect(reach(k)).toBeLessThan(rim(on[k], k) + 0.05);
  // every sheet has a stretch of it, one after another
  for (let i = 0; i < SHEETS; i++) {
    expect(spans[i][1]).toBeGreaterThan(spans[i][0]);
    if (i > 0) expect(spans[i][0]).toBe(spans[i - 1][1] + 1);
  }
});

it('knows how far to turn to bring the climber to the front', () => {
  for (let k = 0; k < TRAIL_POINTS - 10; k++) {
    const nearness = zs[k] * Math.cos(turns[k]) - xs[k] * Math.sin(turns[k]);
    expect(nearness).toBeCloseTo(reach(k), 2);
  }
});

it('climbs every sheet for an equal share of the way', () => {
  expect(climberAt(TRAIL, 0)).toBe(0);
  expect(climberAt(TRAIL, 1)).toBe(TRAIL_POINTS - 1);
  expect(climberAt(TRAIL, 2)).toBe(TRAIL_POINTS - 1);
  let last = 0;
  for (let p = 0; p <= 1; p += 0.01) {
    const at = climberAt(TRAIL, p);
    expect(at).toBeGreaterThanOrEqual(last);
    last = at;
    const i = Math.min(SHEETS - 1, Math.floor(p * SHEETS));
    expect(on[Math.floor(at)]).toBe(i);
    if (i > 0) expect(climbed(i - 1, p)).toBe(1);
    if (i < SHEETS - 1) expect(climbed(i + 1, p)).toBe(0);
  }
  expect(climbed(3, 3.5 / SHEETS)).toBeCloseTo(0.5);
});

it('plants no tree on the trail and pitches the tents along it', () => {
  for (const [level, trees] of TREES.entries()) {
    for (const t of trees) {
      for (let k = 0; k < TRAIL_POINTS; k++) {
        if (on[k] === level - 1) {
          expect(Math.hypot(xs[k] - t.x, zs[k] - t.z)).toBeGreaterThan(0.06);
        }
      }
    }
  }
  expect(CAMPS.map((p) => on[Math.round(climberAt(TRAIL, p))])).toEqual([3, 7, 10]);
});
