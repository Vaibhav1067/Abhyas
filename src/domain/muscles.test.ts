import { bodyDots, muscleAt } from './body';
import { BODY_MUSCLES, muscleHeat, restedGroups, type WorkedSet, workOf } from './muscles';

const NOW = new Date(2026, 11, 22, 18).getTime();
const HOUR = 3_600_000;
const sets = (
  n: number,
  primaryMuscle: string,
  hoursAgo: number,
  more: Partial<WorkedSet> = {},
): WorkedSet[] =>
  Array.from({ length: n }, () => ({
    day: '2026-12-22',
    startedAt: NOW - hoursAgo * HOUR,
    setType: 'normal' as const,
    primaryMuscle,
    helpers: [],
    ...more,
  }));
const heatOf = (list: WorkedSet[], muscle: (typeof BODY_MUSCLES)[number]) =>
  muscleHeat(list, NOW)[BODY_MUSCLES.indexOf(muscle)];

describe('muscleHeat', () => {
  it('is hot after a full session and cools over three and a half days', () => {
    const after = [0, 24, 48, 72, 84, 200].map((h) => heatOf(sets(10, 'chest', h), 'chest'));
    expect(after[0]).toBe(1);
    expect(after[4]).toBe(0);
    expect(after[5]).toBe(0);
    for (let i = 1; i < 5; i++) expect(after[i]).toBeLessThan(after[i - 1]);
  });

  it('warms the muscles that helped, less', () => {
    const bench = sets(6, 'chest', 1, { helpers: ['triceps'] });
    expect(heatOf(bench, 'triceps')).toBeGreaterThan(0.2);
    expect(heatOf(bench, 'triceps')).toBeLessThan(heatOf(bench, 'chest'));
    expect(heatOf(bench, 'back')).toBe(0);
  });

  it('skips warm-ups, cardio and a clock set back', () => {
    expect(heatOf(sets(5, 'chest', 1, { setType: 'warmup' }), 'chest')).toBe(0);
    expect(muscleHeat(sets(5, 'cardio', 1), NOW).every((h) => h === 0)).toBe(true);
    expect(heatOf(sets(8, 'quads', -30), 'quads')).toBe(1);
  });
});

it('calls a group rested only when all of it is', () => {
  const heat = muscleHeat([...sets(10, 'quads', 5), ...sets(9, 'biceps', 80)], NOW);
  expect(restedGroups(heat)).toEqual({
    rested: ['chest', 'back', 'shoulders', 'arms', 'core'],
    warm: ['legs'],
  });
  expect(restedGroups(muscleHeat([], NOW)).warm).toEqual([]);
});

it('counts a muscle’s own sets, and when it only helped', () => {
  const list = [
    ...sets(4, 'chest', 30, { day: '2026-12-21', helpers: ['triceps'] }),
    ...sets(3, 'chest', 60, { day: '2026-12-19' }),
    ...sets(9, 'chest', 400, { day: '2026-12-05' }),
  ];
  expect(workOf(list, 'chest', '2026-12-16')).toEqual({ own: 7, helped: 0, last: '2026-12-21' });
  expect(workOf(list, 'triceps', '2026-12-16')).toEqual({ own: 0, helped: 4, last: '2026-12-21' });
  expect(workOf(list, 'back', '2026-12-16')).toEqual({ own: 0, helped: 0, last: null });
});

describe('the figure', () => {
  const body = bodyDots(58, BODY_MUSCLES);

  it('has every muscle on both sides, each with a place to glow', () => {
    BODY_MUSCLES.forEach((_, m) => {
      const xs = body.x.filter((_x, i) => body.muscle[i] === m);
      expect(xs.filter((x) => x > 0.5).length).toBeGreaterThan(8);
      expect(xs.filter((x) => x < -0.5).length).toBeGreaterThan(8);
    });
    expect(body.glows).toHaveLength(BODY_MUSCLES.length * 2);
    const [left, right] = body.glows.filter((g) => BODY_MUSCLES[g.muscle] === 'back');
    expect(left.at.x).toBeCloseTo(-right.at.x, 0);
    expect(left.nz).toBeLessThan(-0.4);
    for (let i = 0; i < body.n; i++) {
      expect(Math.hypot(body.nx[i], body.nz[i])).toBeLessThan(1.0001);
    }
    expect(body.slices.at(-1)?.to).toBe(body.n);
  });

  it('finds the muscle under a finger, from the front and from behind', () => {
    const at = (turn: number, x: number, y: number) => BODY_MUSCLES[muscleAt(body, turn, x, y)];
    expect(at(0, 5, 75)).toBe('chest');
    expect(at(0, 0, 62)).toBe('core');
    expect(at(0, 6, 38)).toBe('quads');
    expect(at(Math.PI, 5, 72)).toBe('back');
    expect(at(Math.PI, 6, 38)).toBe('hamstrings');
    expect(at(Math.PI, 5, 52)).toBe('glutes');
    // the head, and thin air
    expect(at(0, 0, 94)).toBeUndefined();
    expect(at(0, 40, 50)).toBeUndefined();
  });
});
