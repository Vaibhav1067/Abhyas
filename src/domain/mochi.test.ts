import { type MochiFacts, mochiPose } from './mochi';

const quiet: MochiFacts = {
  hour: 15,
  streak: null,
  session: { day: 'Pull' },
  protein: { grams: 0, goalG: 120, waterMl: 0 },
  dsa: { solvedToday: 0, left: 2 },
  habits: { done: 0, total: 3 },
};
const pose = (p: Partial<MochiFacts> = {}) => mochiPose({ ...quiet, ...p });

it('waits quietly while nothing is logged: asleep in the morning, chai from 9 pm', () => {
  expect(pose({ hour: 3 })).toBe('hello');
  expect(pose({ hour: 8 })).toBe('sleepy');
  expect(pose({ hour: 12 })).toBe('hello');
  expect(pose({ hour: 20 })).toBe('hello');
  expect(pose({ hour: 21 })).toBe('chai');
  expect(pose({ hour: 21, protein: { grams: 0, goalG: 120, waterMl: 250 } })).toBe('hello');
});

it('shows what was earned, the biggest first', () => {
  const protein = { grams: 120, goalG: 120, waterMl: 0 };
  const dsa = { solvedToday: 2, left: 0 };
  expect(pose({ dsa })).toBe('laptop');
  expect(pose({ dsa, protein })).toBe('bowl');
  expect(pose({ dsa, protein, session: 'done' })).toBe('flex');
  expect(pose({ dsa, protein, session: 'done', habits: { done: 3, total: 3 } })).toBe('sparkle');
});

it('rests on a rest day, until something is earned', () => {
  expect(pose({ session: 'rest', hour: 8 })).toBe('blanket');
  expect(pose({ session: 'rest', dsa: { solvedToday: 1, left: 0 } })).toBe('laptop');
});

it('wears the crown only on the day a streak reaches 30, not while it rests there', () => {
  const gym = (days: number) => ({ key: 'gym' as const, days });
  const water = { grams: 0, goalG: 120, waterMl: 250 };
  expect(pose({ streak: gym(30), session: 'done' })).toBe('crown');
  expect(pose({ streak: gym(31), session: 'done' })).toBe('flex');
  expect(pose({ streak: gym(30), session: 'rest', protein: water })).toBe('blanket');
  // yesterday's 30, before today's goal is met
  expect(pose({ streak: { key: 'protein', days: 30 }, protein: water })).toBe('hello');
});

it('earns nothing from modules that are off, no habits due, or no goal', () => {
  expect(pose({ protein: null, dsa: null, habits: null, session: null })).toBe('hello');
  expect(pose({ habits: { done: 0, total: 0 } })).toBe('hello');
  expect(pose({ protein: { grams: 0, goalG: 0, waterMl: 0 } })).toBe('hello');
  expect(pose({ dsa: { solvedToday: 0, left: 0 } })).toBe('hello');
});
