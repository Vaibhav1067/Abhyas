import { night, paper } from '@/theme/tokens';

import { MOCHI_POSES } from './mochi';
import { MOCHI_BOX, mochiSvg } from './mochiArt';

it('keeps one body and gives every pose its own face or props', () => {
  for (const c of [paper, night]) {
    const all = MOCHI_POSES.map((pose) => mochiSvg(pose, c));
    expect(new Set(all).size).toBe(MOCHI_POSES.length);
    for (const svg of all) {
      expect(svg).toContain('M30 62C30 38 46 26 60 26');
      expect(svg).not.toMatch(/undefined|NaN/);
    }
  }
});

it('hello is the face on the app icon', () => {
  const svg = mochiSvg('hello', paper);
  // eyes, blush and smile as in scripts/make-assets.py
  for (const part of [
    'x="46" y="52" width="7" height="10"',
    'cx="42" cy="68"',
    'M55 70Q60 75 65 70',
  ])
    expect(svg).toContain(part);
  expect(svg).toContain(paper.habit);
});

it('stays inside its box', () => {
  const { x, y, size } = MOCHI_BOX;
  for (const pose of MOCHI_POSES) {
    // absolute points only; that is every M, L, C and Q here
    for (const [, nums] of mochiSvg(pose, paper).matchAll(/[MLCQ]([\d. ]+)/g)) {
      const n = nums.trim().split(' ').map(Number);
      n.forEach((v, i) => {
        const lo = i % 2 ? y : x;
        expect(v).toBeGreaterThanOrEqual(lo);
        expect(v).toBeLessThanOrEqual(lo + size);
      });
    }
  }
});
