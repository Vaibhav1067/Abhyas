import { effortSets } from './effort';

it.each([
  [4, 'light', 3],
  [3, 'light', 2],
  [1, 'light', 1],
  [4, 'normal', 4],
  [3, 'hard', 4],
] as const)('%i sets on a %s day are %i', (sets, effort, want) => {
  expect(effortSets(sets, effort)).toBe(want);
});
