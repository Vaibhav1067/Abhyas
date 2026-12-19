import type { SetLike } from './lifting';
import {
  attendanceLevels,
  dayVolumes,
  groupSets,
  prCount,
  deload,
  exerciseSessions,
  isDeloadWeek,
  monthStart,
  movingAverage,
} from './progress';

const s = (
  workoutId: string,
  startedAt: number,
  weightKg: number,
  reps: number,
  extra: Partial<SetLike> = {},
) => ({
  workoutId,
  day: `2026-12-${String(10 + startedAt).padStart(2, '0')}`,
  startedAt,
  setType: 'normal' as const,
  weightKg,
  perSide: false,
  addedOrAssistKg: null,
  reps,
  completed: true,
  ...extra,
});

describe('exerciseSessions', () => {
  it('one point per session, oldest first, with best e1RM, best set and volume', () => {
    const pts = exerciseSessions(
      [
        s('b', 2, 100, 3),
        s('a', 1, 80, 10),
        s('a', 1, 90, 5, { setType: 'warmup' }),
        s('b', 2, 100, 5),
      ],
      'weight_reps',
    );
    expect(pts.map((p) => p.workoutId)).toEqual(['a', 'b']);
    expect(pts[0]).toMatchObject({
      bestE1rm: 106.7,
      bestSet: { load: 80, reps: 10 },
      volumeKg: 800,
    });
    expect(pts[1]).toMatchObject({
      bestSet: { load: 100, reps: 5 },
      volumeKg: 800,
      bestE1rm: 116.7,
    });
  });
  it('drops sessions with no working sets; bodyweight has no e1RM', () => {
    expect(exerciseSessions([s('a', 1, 50, 5, { completed: false })], 'weight_reps')).toEqual([]);
    expect(exerciseSessions([s('a', 1, 0, 12)], 'bodyweight_reps')[0].bestE1rm).toBe(0);
  });
});

describe('movingAverage', () => {
  it('averages the trailing 7 calendar days, latest entry per day', () => {
    const pts = movingAverage([
      { day: '2026-12-01', weightKg: 70, at: 1 },
      { day: '2026-12-01', weightKg: 72, at: 2 }, // later entry the same day wins
      { day: '2026-12-04', weightKg: 71, at: 3 },
      { day: '2026-12-08', weightKg: 74, at: 4 }, // 12-01 falls out of the window
    ]);
    expect(pts).toEqual([
      { day: '2026-12-01', avg: 72, weightKg: 72 },
      { day: '2026-12-04', avg: 71.5, weightKg: 71 },
      { day: '2026-12-08', avg: 72.5, weightKg: 74 },
    ]);
  });
  it('is empty for no entries and crosses a year end', () => {
    expect(movingAverage([])).toEqual([]);
    const pts = movingAverage([
      { day: '2026-12-30', weightKg: 70, at: 1 },
      { day: '2027-01-02', weightKg: 72, at: 2 },
    ]);
    expect(pts[1].avg).toBe(71);
  });
});

describe('attendanceLevels', () => {
  it('one level per day, across a month end', () => {
    expect(
      attendanceLevels(new Set(['2026-11-30', '2026-12-02']), '2026-11-29', '2026-12-02'),
    ).toEqual([0, 4, 0, 4]);
  });
});

describe('deload', () => {
  it('every N weeks counted from the start week', () => {
    // started Wed 2026-12-02 (week of Mon 11-30); every 4 weeks → week of 12-21 is week 4
    expect(isDeloadWeek('2026-12-02', 4, '2026-12-14')).toBe(false);
    expect(isDeloadWeek('2026-12-02', 4, '2026-12-21')).toBe(true);
    expect(isDeloadWeek('2026-12-02', 4, '2026-12-27')).toBe(true);
    expect(isDeloadWeek('2026-12-02', 4, '2026-12-28')).toBe(false);
    expect(isDeloadWeek('2026-12-02', 4, '2027-01-18')).toBe(true);
  });
  it('off without a start, a setting, or before the start', () => {
    expect(isDeloadWeek(null, 4, '2026-12-21')).toBe(false);
    expect(isDeloadWeek('2026-12-02', null, '2026-12-21')).toBe(false);
    expect(isDeloadWeek('2026-12-02', 4, '2026-11-01')).toBe(false);
  });
  it('−10 % rounded down to a loadable step, a third fewer sets', () => {
    expect(deload(100, 4, 2.5)).toEqual({ weightKg: 90, sets: 3 });
    expect(deload(62.5, 3, 2.5)).toEqual({ weightKg: 55, sets: 2 });
    expect(deload(22, 1, 2)).toEqual({ weightKg: 18, sets: 1 });
    expect(deload(null, 3, 2.5)).toEqual({ weightKg: null, sets: 2 });
  });
  it('monthStart', () => {
    expect(monthStart('2026-02-28')).toBe('2026-02-01');
  });
});

describe('history aggregates', () => {
  const row = (o: Partial<Parameters<typeof prCount>[0][number]>) => ({
    workoutId: 'a',
    day: '2026-12-14',
    startedAt: 1,
    programDayId: 'push',
    primaryMuscle: 'chest',
    type: 'weight_reps',
    isPr: false,
    setType: 'normal' as const,
    weightKg: 100,
    perSide: false,
    addedOrAssistKg: null,
    reps: 5,
    completed: true,
    ...o,
  });
  const groupOf = (m: string) => (m === 'chest' ? 'chest' : m === 'triceps' ? 'arms' : null);

  it('groupSets counts working sets in range by group', () => {
    const rows = [
      row({}),
      row({ setType: 'warmup' }),
      row({ primaryMuscle: 'triceps' }),
      row({ day: '2026-12-21' }),
      row({ primaryMuscle: 'cardio' }),
    ];
    expect([...groupSets(rows, '2026-12-14', '2026-12-20', groupOf)]).toEqual([
      ['chest', 1],
      ['arms', 1],
    ]);
  });
  it('dayVolumes keeps the last n sessions of one split day', () => {
    const rows = [1, 2, 3].flatMap((n) => [
      row({ workoutId: `w${n}`, startedAt: n, reps: n }),
      row({ workoutId: `w${n}`, startedAt: n, programDayId: 'pull' }),
    ]);
    expect(dayVolumes(rows, 'push', 2).map((v) => v.volumeKg)).toEqual([200, 300]);
  });
  it('prCount from a day, completed only', () => {
    const rows = [
      row({ isPr: true }),
      row({ isPr: true, day: '2026-11-30' }),
      row({ isPr: true, completed: false }),
    ];
    expect(prCount(rows, '2026-12-01')).toBe(1);
  });
});
