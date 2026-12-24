import { type Box, dropIn, type Marbles, marbleRadius, roll, settled } from './marbles';

const tall: Box = { w: 188, h: 176, top: 30, corner: 22 };
const flat: Box = { w: 162, h: 84, top: 30, corner: 22 };

const inside = (m: Marbles, { w, h, top, corner }: Box, slack: number) => {
  m.xs.forEach((x, i) => {
    const y = m.ys[i];
    expect(x).toBeGreaterThan(m.r - slack);
    expect(x).toBeLessThan(w - m.r + slack);
    expect(y).toBeGreaterThan(top + m.r - slack);
    expect(y).toBeLessThan(h - m.r + slack);
    // the tile clips its round corners: no marble may be cut there
    if (corner > m.r && y > h - corner && (x < corner || x > w - corner)) {
      const cx = x < corner ? corner : w - corner;
      expect(Math.hypot(x - cx, y - (h - corner))).toBeLessThan(corner - m.r + slack);
    }
  });
};
const overlap = (m: Marbles) => {
  let most = 0;
  for (let i = 0; i < m.xs.length; i++) {
    for (let j = i + 1; j < m.xs.length; j++) {
      const d = Math.hypot(m.xs[i] - m.xs[j], m.ys[i] - m.ys[j]);
      most = Math.max(most, m.r * 2 - d);
    }
  }
  return most;
};

it.each([1, 2, 3, 5, 8, 12, 18, 24])('%i marbles fall, stay in the tile and come to rest', (n) => {
  for (const box of [tall, flat]) {
    const fits = n * Math.PI * marbleRadius(n, box) ** 2 < 0.62 * box.w * (box.h - box.top);
    if (!fits) continue;
    const m = settled(n, box);
    expect(m.still).toBeGreaterThanOrEqual(0.3);
    inside(m, box, 1.5);
    expect(overlap(m)).toBeLessThan(2);
  }
});

it('rolls to the low side when the phone tilts, turning as it goes', () => {
  const m = settled(3, tall);
  const [before, turned] = [[...m.xs], [...m.turn]];
  for (let i = 0; i < 90; i++) roll(m, tall, 0.7, 0.7, 1 / 60);
  expect(Math.max(...m.xs)).toBeCloseTo(tall.w - m.r, 0);
  m.xs.forEach((x, i) => {
    if (x > before[i] + 5) expect(m.turn[i]).toBeGreaterThan(turned[i]);
  });
  inside(m, tall, 1.5);
});

it.each([1, 2, 3, 4, 5, 6, 8, 12])('%i marbles never wedge: they follow a tilt', (n) => {
  for (const box of [tall, flat]) {
    const m = settled(n, box);
    const middle = (gx: number) => {
      for (let i = 0; i < 150; i++) roll(m, box, gx, 0.79, 1 / 60);
      return m.xs.reduce((sum, x) => sum + x, 0) / n;
    };
    expect(middle(0.61) - middle(-0.61)).toBeGreaterThan(14);
  }
});

it('survives a shake and frames that come late', () => {
  const m = dropIn(8, tall);
  for (let i = 0; i < 200; i++) roll(m, tall, Math.sin(i) * 2.5, Math.cos(i * 1.7) * 2.5, 1 / 30);
  inside(m, tall, 6);
  for (const v of [...m.xs, ...m.ys, ...m.turn]) expect(Number.isFinite(v)).toBe(true);
});

it('is as big as it can be for the number there are', () => {
  expect(marbleRadius(2, tall)).toBe(33);
  expect(marbleRadius(3, tall)).toBe(27);
  expect(marbleRadius(8, tall)).toBeLessThan(marbleRadius(5, tall));
  expect(marbleRadius(40, tall)).toBe(12);
  expect(marbleRadius(1, flat)).toBeLessThanOrEqual(25);
});
