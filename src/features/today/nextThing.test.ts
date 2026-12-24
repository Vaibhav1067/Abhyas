import type { BriefInput } from '@/domain/today';

import { nextThing } from './nextThing';

const day: BriefInput = {
  session: { day: 'Push' },
  proteinLeftG: 28,
  dsa: { left: 2, reviews: 1, solvedToday: 0 },
  due: 1,
  habitsLeft: 3,
};
const say = (v: Partial<BriefInput>) =>
  nextThing({ ...day, ...v })
    .map((p) => p.text)
    .join('');

it('names one thing, the next open one', () => {
  expect(say({ session: 'running' })).toBe('Workout running.');
  expect(say({})).toBe('One task due.');
  expect(say({ due: 0 })).toBe('Push day.');
  expect(say({ due: 0, session: 'done' })).toBe('28 g of protein to go.');
  const fed = { due: 0, session: 'done', proteinLeftG: 0 } as const;
  expect(say(fed)).toBe('Two problems.');
  expect(say({ ...fed, dsa: { left: 0, reviews: 1, solvedToday: 2 } })).toBe('One review.');
  expect(say({ ...fed, dsa: null })).toBe('Three rituals to go.');
});

it('says how the day stands when nothing is open', () => {
  const clear = { due: 0, proteinLeftG: 0, dsa: null, habitsLeft: 0 };
  expect(say({ ...clear, session: 'rest' })).toBe('Rest day.');
  expect(say({ ...clear, session: 'done' })).toBe('Workout done.');
  expect(say({ ...clear, session: null })).toBe('A clear day.');
});
