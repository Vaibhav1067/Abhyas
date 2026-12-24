import { landing, longMarkEvery, marks, valueAt, withStretch } from './ruler';

it('puts a long mark on every 10 where the step allows', () => {
  expect([1.25, 2, 2.5, 1, 5].map(longMarkEvery)).toEqual([8, 5, 4, 5, 5]);
});

it('keeps values on the step, without float dust or -0', () => {
  expect(valueAt(25, 2.5)).toBe(62.5);
  expect(valueAt(3, 0.1)).toBe(0.3);
  expect(Object.is(valueAt(-0, 2.5), 0)).toBe(true);
});

it('lands on the nearest mark, further with a flick, never past the ends', () => {
  const { lo, hi } = marks(2.5, 0, 1000);
  expect([lo, hi]).toEqual([0, 400]);
  expect(landing(24.4, 0, lo, hi)).toBe(24);
  expect(landing(24.4, 20, lo, hi)).toBe(28);
  expect(landing(1, -50, lo, hi)).toBe(0);
  expect(landing(399, 500, lo, hi)).toBe(400);
});

it('an odd weight lands on the grid', () => {
  // 61.25 kg on a 2.5 kg step
  expect(valueAt(landing(61.25 / 2.5, 0, 0, 400), 2.5)).toBe(62.5);
});

it('marks stay inside limits that are off the step', () => {
  expect(marks(2.5, -200, 200)).toEqual({ lo: -80, hi: 80 });
  expect(marks(4, 1, 10)).toEqual({ lo: 1, hi: 2 });
});

it('gives a little past the ends', () => {
  expect(withStretch(-4, 0, 10)).toBe(-1);
  expect(withStretch(14, 0, 10)).toBe(11);
  expect(withStretch(5, 0, 10)).toBe(5);
});
