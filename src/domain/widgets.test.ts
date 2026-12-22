import {
  along,
  climb,
  dotSize,
  dotWidth,
  fitGrid,
  levelY,
  liquidPath,
  litDots,
  litres,
  padCells,
  ringDots,
  share,
  surfacePath,
} from './widgets';

describe('share', () => {
  it('stays in 0–1 and treats no goal as no progress', () => {
    expect(share(60, 120)).toBe(0.5);
    expect(share(300, 120)).toBe(1);
    expect(share(-5, 120)).toBe(0);
    expect(share(0, 0)).toBe(0);
    expect(share(50, 0)).toBe(0);
  });
});

describe('numbers', () => {
  it('fits the size to the narrower side', () => {
    expect(dotWidth('1.5')).toBeCloseTo(1.32);
    expect(dotSize('100', 81, 500)).toBeCloseTo(50);
    expect(dotSize('1', 500, 35)).toBeCloseTo(50);
    expect(dotSize('1000', 81, 500)).toBeLessThan(dotSize('100', 81, 500));
  });
  it('writes litres', () => {
    expect(litres(0)).toBe('0.0');
    expect(litres(1500)).toBe('1.5');
    expect(litres(12400)).toBe('12');
  });
});

describe('liquid', () => {
  it('rises with progress, shows the first drop and never passes the top', () => {
    expect(levelY(0, 10, 110)).toBeNull();
    expect(levelY(0.001, 10, 110)).toBe(104);
    expect(levelY(0.5, 10, 110)).toBe(60);
    expect(levelY(4, 10, 110)).toBe(10);
  });
  it('runs edge to edge, is pulled up under a blob and closes at the bottom', () => {
    const flat = surfacePath(0, 100, 50, 0);
    expect(flat.startsWith('M0 50L')).toBe(true);
    expect(flat.endsWith('L100 50')).toBe(true);
    expect(surfacePath(0, 100, 50, 0, [{ x: 40, r: 8, pull: 20 }])).toContain('L40 30L');
    expect(liquidPath(flat, 0, 100, 120).endsWith('L100 120L0 120Z')).toBe(true);
  });
});

describe('dot rings', () => {
  it('starts at twelve and goes clockwise', () => {
    const dots = ringDots(50, 50, 40, 8);
    expect(dots[0]).toEqual({ x: 50, y: 10 });
    expect(dots[1].x).toBeGreaterThan(50);
    expect(dots).toHaveLength(31);
    expect(ringDots(10, 10, 2, 8)).toHaveLength(12);
  });
  it('lights a dot for any progress and all only at the goal', () => {
    expect([0, 0.001, 0.5, 0.999, 1].map((p) => litDots(p, 20))).toEqual([0, 1, 10, 19, 20]);
  });
});

describe('the climb', () => {
  const box = { x: 0, y: 100, w: 100, h: 50 };
  it('walks the trail by length', () => {
    const l = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 30 },
    ];
    expect(along(l, 0)).toEqual({ x: 0, y: 0 });
    expect(along(l, 0.5)).toEqual({ x: 10, y: 10 });
    expect(along(l, 1)).toEqual({ x: 10, y: 30 });
  });
  it('puts the climber at the base, on the peak, and never past it', () => {
    const base = climb(box, 0, 200, 6);
    expect(base.climber).toEqual({ x: 20, y: 142 });
    expect(base.dots.filter((d) => d.passed)).toHaveLength(1);
    const top = climb(box, 260, 200, 6);
    expect(top.climber).toEqual(top.peak);
    expect(top.dots.every((d) => d.passed)).toBe(true);
    expect(climb(box, 5, 0, 6).climber).toEqual(base.climber);
  });
});

describe('fitGrid', () => {
  it('spreads what fits and keeps the last cell for the rest', () => {
    expect(fitGrid(3, 5, 2)).toEqual({ rows: 1, cols: 3, shown: 3, more: 0 });
    expect(fitGrid(7, 5, 2)).toEqual({ rows: 2, cols: 4, shown: 7, more: 0 });
    expect(fitGrid(10, 5, 2)).toEqual({ rows: 2, cols: 5, shown: 10, more: 0 });
    expect(fitGrid(12, 5, 2)).toEqual({ rows: 2, cols: 5, shown: 9, more: 3 });
    expect(fitGrid(5, 4.9, 0.4)).toEqual({ rows: 1, cols: 4, shown: 3, more: 2 });
  });
});

describe('padCells', () => {
  const box = { x: 6, y: 6, w: 98, h: 98 };
  it('fills the box with 1–4 tiles', () => {
    expect(padCells(1, box, 6)).toEqual([box]);
    expect(padCells(2, box, 6).map((c) => [c.y, c.w, c.h])).toEqual([
      [6, 98, 46],
      [58, 98, 46],
    ]);
    expect(padCells(3, box, 6).map((c) => c.w)).toEqual([98, 46, 46]);
    expect(padCells(4, box, 6)[3]).toEqual({ x: 58, y: 58, w: 46, h: 46 });
  });
});
