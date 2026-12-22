import { emberStage } from './ember';

it('grows at 3, 7, 14 and 30 days', () => {
  expect([0, 2, 3, 6, 7, 13, 14, 29, 30, 1204].map(emberStage)).toEqual([
    0, 0, 1, 1, 2, 2, 3, 3, 4, 4,
  ]);
});
