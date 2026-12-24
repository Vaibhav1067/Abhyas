import { emberStage, fireHeat } from './ember';

it('grows at 3, 7, 14 and 30 days', () => {
  expect([0, 2, 3, 6, 7, 13, 14, 29, 30, 1204].map(emberStage)).toEqual([
    0, 0, 1, 1, 2, 2, 3, 3, 4, 4,
  ]);
});

it('burns a little higher every day until day 30', () => {
  expect(fireHeat(0)).toBeCloseTo(0.04);
  expect(fireHeat(30)).toBe(1);
  expect(fireHeat(1204)).toBe(1);
  for (let d = 0; d < 30; d++) expect(fireHeat(d + 1)).toBeGreaterThan(fireHeat(d));
});
