import { moonPath } from './moon';

/** Share of the disc under the path: the right half, plus or minus half the terminator's ellipse. */
function litShare(path: string) {
  const m = /A([\d.]+) \S+ 0 0 1 \S+ [\d.]+A([\d.]+) \S+ 0 0 (\d)/.exec(path);
  if (!m) return 0;
  return 0.5 + ((m[3] === '1' ? 1 : -1) * Number(m[2])) / (2 * Number(m[1]));
}

it.each([0, 1, 25, 50, 62, 99, 100])('lights %s%% of the disc', (score) => {
  expect(litShare(moonPath(50, 40, 30, score / 100)) * 100).toBeCloseTo(score, 0);
});

it('spans exactly two radii at any size, or SVG would shift the arc', () => {
  for (let r = 12; r < 60; r += 0.37) {
    const [, top, rim, bottom] =
      /^M\S+ ([\d.]+)A([\d.]+) \S+ 0 0 1 \S+ ([\d.]+)A/.exec(moonPath(87.5, r + 9.44, r, 1)) ?? [];
    expect(Number(bottom) - Number(top)).toBeCloseTo(2 * Number(rim), 5);
  }
});
