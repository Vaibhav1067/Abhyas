import {
  dayScore as score,
  dsaAmount,
  habitOutcome,
  habitsAmount,
  type ScoredHabit,
  type ScoreWeights,
  scoreWeightDefaults,
  tasksAmount,
  workoutAmount,
} from './dayscore';
import { type HabitLite, habitStats } from './habits';
import type { PlanDay } from './schedule';

const NONE = { protein: null, workout: null, dsa: null, habits: null, tasks: null };
const ALL = { gym: true, protein: true, dsa: true, habits: true, deadlines: true };
const dayScore = (a: Parameters<typeof score>[0], w: ScoreWeights, modules = ALL) =>
  score(a, w, modules);
const W = scoreWeightDefaults; // 25 25 20 20 10
const TODAY = '2026-12-23'; // a Wednesday

describe('dayScore', () => {
  it('mixes the parts by weight', () => {
    const s = dayScore(
      {
        protein: { done: 60, of: 120 },
        workout: { done: 1, of: 1 },
        dsa: { done: 0, of: 2 },
        habits: { done: 3, of: 4 },
        tasks: { done: 1, of: 2 },
      },
      W,
    );
    expect(s.score).toBe(58); // 12.5 + 25 + 0 + 15 + 5 = 57.5
    expect(s.parts.protein).toEqual({ done: 60, of: 120, pct: 50, share: 25 });
  });

  it('rescales when parts drop out, and caps a part at 100', () => {
    const s = dayScore({ ...NONE, protein: { done: 300, of: 120 }, dsa: { done: 0, of: 1 } }, W);
    expect(s.score).toBe(56); // 25 / 45
    expect(s.parts.protein).toMatchObject({ pct: 100, share: 56 });
    expect(s.parts.workout).toBeNull();
  });

  it('has no score when nothing applies: no parts, nothing due, or only zero-weight parts', () => {
    expect(dayScore(NONE, W).score).toBeNull();
    expect(dayScore({ ...NONE, tasks: { done: 0, of: 0 } }, W).score).toBeNull();
    expect(dayScore({ ...NONE, tasks: { done: 1, of: 1 } }, { ...W, tasks: 0 }).score).toBeNull();
  });

  it('is 0, not null, when something applies and nothing is done', () => {
    expect(dayScore({ ...NONE, protein: { done: 0, of: 120 } }, W).score).toBe(0);
  });

  it('falls back to the default weights when all are 0', () => {
    const zero = { protein: 0, workout: 0, dsa: 0, habits: 0, tasks: 0 };
    const amounts = { ...NONE, protein: { done: 1, of: 1 }, tasks: { done: 0, of: 1 } };
    expect(dayScore(amounts, zero)).toEqual(dayScore(amounts, W));
    // a switched-off module's weight doesn't stop the fallback
    const onlyDsa = { ...zero, dsa: 20 };
    expect(dayScore(amounts, onlyDsa).score).toBeNull();
    expect(dayScore(amounts, onlyDsa, { ...ALL, dsa: false })).toEqual(dayScore(amounts, W));
  });
});

describe('workoutAmount', () => {
  const day = (id: string, kind: PlanDay['kind'], weekday: number | null, sortOrder: number) => ({
    id,
    name: id,
    kind,
    weekday,
    sortOrder,
  });
  const fixed = {
    mode: 'fixed_weekdays' as const,
    days: [
      day('push', 'workout', 3, 0),
      day('rest', 'rest', 4, 1),
      day('walk', 'active_recovery', 5, 2),
    ],
    rotationIndex: 0,
    startedDay: '2026-12-01',
  };
  const at = (d: string, more = {}) =>
    workoutAmount({ day: d, today: TODAY, done: false, program: fixed, overrides: {}, ...more });

  it('counts a planned day, done or not', () => {
    expect(at(TODAY)).toEqual({ done: 0, of: 1 });
    expect(at(TODAY, { done: true })).toEqual({ done: 1, of: 1 });
    expect(at('2026-12-16')).toEqual({ done: 0, of: 1 });
  });

  it('drops out on rest, recovery and unplanned days, and before the program', () => {
    expect(at('2026-12-17')).toBeNull();
    expect(at('2026-12-18')).toBeNull();
    expect(at('2026-12-19')).toBeNull();
    expect(at('2026-11-25')).toBeNull();
    expect(at(TODAY, { program: null })).toBeNull();
  });

  it('follows the overrides: a day turned to rest drops out, a skipped session does not', () => {
    expect(at(TODAY, { overrides: { [TODAY]: { kind: 'rest' } } })).toBeNull();
    expect(at(TODAY, { overrides: { [TODAY]: { kind: 'skip' } } })).toEqual({ done: 0, of: 1 });
  });

  it('knows a rotation only for today; past days count only when trained', () => {
    const program = { ...fixed, mode: 'rotation' as const };
    expect(at(TODAY, { program })).toEqual({ done: 0, of: 1 });
    expect(at('2026-12-22', { program })).toBeNull();
    expect(at('2026-12-22', { program, done: true })).toEqual({ done: 1, of: 1 });
  });
});

describe('dsaAmount', () => {
  const base = { solvedBefore: 10, target: 20, targetDay: '2026-12-26' }; // 4 days left on TODAY
  it('uses the pace of that morning, so solving does not move the goal', () => {
    const solvedPerDay = new Map([
      ['2026-12-20', 2],
      [TODAY, 3],
      ['2026-12-24', 5],
    ]);
    expect(dsaAmount({ ...base, day: TODAY, solvedPerDay })).toEqual({ done: 3, of: 2 });
  });
  it('still counts the day the target is reached, and drops out after it', () => {
    const solvedPerDay = new Map([[TODAY, 10]]);
    expect(dsaAmount({ ...base, day: TODAY, solvedPerDay })).toEqual({ done: 10, of: 3 });
    expect(dsaAmount({ ...base, day: '2026-12-24', solvedPerDay })).toBeNull();
  });
  it('works on the last day (everything left) and drops out once the date has passed', () => {
    const solvedPerDay = new Map<string, number>();
    expect(dsaAmount({ ...base, day: '2026-12-26', solvedPerDay })?.of).toBe(10);
    expect(dsaAmount({ ...base, day: '2026-12-27', solvedPerDay })).toBeNull();
  });
});

describe('habits', () => {
  const habit = (schedule: HabitLite['schedule'], days: string[]): ScoredHabit => ({
    archived: false,
    lastLogged: days[days.length - 1] ?? null,
    type: 'yes_no',
    targetCount: null,
    schedule,
    createdAt: new Date(2026, 10, 1).getTime(),
    values: new Map(days.map((d) => [d, 1])),
  });
  const week = Array.from({ length: 7 }, (_, i) => `2026-12-${14 + i}`); // Mon 14 … Sun 20
  const outcomes = (h: HabitLite) => week.map((d) => habitOutcome(h, d));

  it('counts an X-times-a-week habit exactly X times a week', () => {
    const three = { kind: 'times_per_week', times: 3 } as const;
    expect(outcomes(habit(three, [week[0], week[1]]))).toEqual([
      true,
      true,
      null,
      null,
      null,
      null,
      false,
    ]);
    expect(outcomes(habit(three, []))).toEqual([null, null, null, null, false, false, false]);
    expect(outcomes(habit(three, week.slice(0, 5)))).toEqual([
      true,
      true,
      true,
      null,
      null,
      null,
      null,
    ]);
  });

  it('drops days off schedule and days before the habit existed', () => {
    const monday = habit({ kind: 'weekdays', days: [1] }, []);
    expect(outcomes(monday)).toEqual([false, null, null, null, null, null, null]);
    expect(habitOutcome(monday, '2026-10-26')).toBeNull();
    const daily = habit({ kind: 'daily' }, [week[0]]);
    expect(habitsAmount([monday, daily], week[0], TODAY)).toEqual({ done: 1, of: 2 });
    expect(habitsAmount([monday], week[1], TODAY)).toEqual({ done: 0, of: 0 });
  });
});

describe('habits agree with habitStats', () => {
  const three = { kind: 'times_per_week', times: 3 } as const;
  const make = (schedule: HabitLite['schedule'], created: number, days: string[]): HabitLite => ({
    type: 'yes_no',
    targetCount: null,
    schedule,
    createdAt: new Date(2026, 11, created).getTime(),
    values: new Map(days.map((d) => [d, 1])),
  });
  it.each([
    ['created mid-week, short of X', make(three, 11, ['2026-12-12', '2026-12-14'])],
    ['ticked before it existed', make({ kind: 'daily' }, 17, ['2026-12-10', '2026-12-17'])],
    ['ticked off schedule', make({ kind: 'weekdays', days: [1] }, 3, ['2026-12-07', '2026-12-08'])],
    [
      'back-filled past X',
      make(
        three,
        14,
        ['07', '08', '09', '10', '11'].map((d) => `2026-12-${d}`),
      ),
    ],
  ])('%s', (_, h) => {
    const outcomes = Array.from({ length: 20 }, (_x, i) =>
      habitOutcome(h, `2026-12-${String(i + 1).padStart(2, '0')}`),
    ).filter((o) => o !== null);
    const pct = Math.round((outcomes.filter(Boolean).length / outcomes.length) * 100);
    // as of the next Monday, so every week is over
    expect(pct).toBe(habitStats(h, '2026-12-21').completion);
  });
});

it('an archived habit counts on past days up to its last log, never today', () => {
  const h: ScoredHabit = {
    type: 'yes_no',
    targetCount: null,
    schedule: { kind: 'daily' },
    createdAt: new Date(2026, 11, 1).getTime(),
    values: new Map([['2026-12-10', 1]]),
    archived: true,
    lastLogged: '2026-12-10',
  };
  expect(habitsAmount([h], '2026-12-09', TODAY)).toEqual({ done: 0, of: 1 });
  expect(habitsAmount([h], '2026-12-10', TODAY)).toEqual({ done: 1, of: 1 });
  expect(habitsAmount([h], '2026-12-11', TODAY).of).toBe(0);
  expect(habitsAmount([h], '2026-12-10', '2026-12-10').of).toBe(0);
  expect(habitsAmount([{ ...h, lastLogged: null }], '2026-12-09', TODAY).of).toBe(0);
});

it('tasksAmount counts tasks due that day that were finished by its end', () => {
  const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
  const tasks = [
    { dueDay: TODAY, completedAt: at(23, 23) },
    { dueDay: TODAY, completedAt: at(20, 9) },
    { dueDay: TODAY, completedAt: at(24, 0) }, // after midnight: late
    { dueDay: TODAY, completedAt: null },
    { dueDay: null, completedAt: at(23, 10) },
    { dueDay: '2026-12-24', completedAt: null },
  ];
  expect(tasksAmount(tasks, TODAY)).toEqual({ done: 2, of: 4 });
});
