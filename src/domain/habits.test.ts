import { addDays, type DayKey, parseDay } from '@/utils/dates';

import {
  habitHeat,
  type HabitInput,
  type HabitLite,
  habitProblem,
  habitStats,
  habitStep,
  habitTarget,
  isDone,
  isDue,
  monthGrid,
  weekOf,
} from './habits';

const range = (from: DayKey, to: DayKey) => {
  const out: DayKey[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const habit = (
  created: DayKey,
  done: DayKey[],
  p: Partial<Omit<HabitLite, 'createdAt' | 'values'>> = {},
): HabitLite => ({
  type: 'yes_no',
  targetCount: null,
  schedule: { kind: 'daily' },
  createdAt: parseDay(created).getTime() + 20 * 3_600_000, // made in the evening
  values: new Map(done.map((d) => [d, 1])),
  ...p,
});
const without = (days: DayKey[], ...gone: DayKey[]) => days.filter((d) => !gone.includes(d));
const times = (n: number) => ({ schedule: { kind: 'times_per_week' as const, times: n } });

describe('isDue', () => {
  it('daily: from the creation day on', () => {
    const h = habit('2026-12-10', []);
    expect(isDue(h, '2026-12-09')).toBe(false);
    expect(isDue(h, '2026-12-10')).toBe(true);
  });

  it('weekdays: only the chosen ISO days', () => {
    const h = habit('2026-12-01', [], { schedule: { kind: 'weekdays', days: [1, 7] } });
    expect(range('2026-12-07', '2026-12-13').filter((d) => isDue(h, d))).toEqual([
      '2026-12-07',
      '2026-12-13',
    ]);
  });

  it('times per week: until the target is met, again next Monday', () => {
    const h = habit('2026-12-01', ['2026-12-07', '2026-12-09'], times(2));
    expect(isDue(h, '2026-12-09')).toBe(true); // the day that met it stays due (and done)
    expect(isDue(h, '2026-12-10')).toBe(false);
    expect(isDue(h, '2026-12-14')).toBe(true);
  });
});

it('done vs target per type', () => {
  const values = new Map([['2026-12-10', 7]]);
  const h = { ...habit('2026-12-01', []), values };
  expect(isDone(h, '2026-12-10')).toBe(true);
  expect(isDone(h, '2026-12-11')).toBe(false);
  expect(isDone({ ...h, type: 'count', targetCount: 8 }, '2026-12-10')).toBe(false);
  expect(isDone({ ...h, type: 'duration', targetCount: 7 }, '2026-12-10')).toBe(true);
  expect(habitTarget({ type: 'yes_no', targetCount: 8 })).toBe(1);
});

describe('habitStats: daily', () => {
  it('a new habit has no streak and no percentage', () => {
    expect(habitStats(habit('2026-12-20', []), '2026-12-20')).toEqual({
      current: 0,
      best: 0,
      frozen: new Set(),
      held: false,
      completion: null,
    });
  });

  it('today never breaks a streak or takes a freeze', () => {
    const s = habitStats(habit('2026-12-01', range('2026-12-01', '2026-12-09')), '2026-12-10');
    expect(s).toMatchObject({ current: 9, best: 9, completion: 100 });
    expect(s.frozen.size).toBe(0);
  });

  it('two misses a month are frozen without adding to the streak, the third breaks it', () => {
    const all = range('2026-12-01', '2026-12-20');
    const two = habitStats(
      habit('2026-12-01', without(all, '2026-12-05', '2026-12-10')),
      '2026-12-20',
    );
    expect(two).toMatchObject({ current: 18, best: 18, completion: 90 });
    expect([...two.frozen]).toEqual(['2026-12-05', '2026-12-10']);
    const three = habitStats(
      habit('2026-12-01', without(all, '2026-12-05', '2026-12-10', '2026-12-15')),
      '2026-12-20',
    );
    expect(three).toMatchObject({ current: 5, best: 12 });
  });

  it('the allowance is per calendar month, across a year end and a leap February', () => {
    const ny = without(
      range('2026-12-20', '2027-01-10'),
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    );
    expect(habitStats(habit('2026-12-20', ny), '2027-01-10')).toMatchObject({ current: 18 });
    const leap = without(
      range('2028-02-20', '2028-03-05'),
      '2028-02-27',
      '2028-02-28',
      '2028-02-29',
    );
    const s = habitStats(habit('2028-02-20', leap), '2028-03-05');
    expect(s.current).toBe(5); // 29 Feb is a third February miss
    expect([...s.frozen]).toEqual(['2028-02-27', '2028-02-28']);
  });

  it('says when a freeze is holding the streak, until the next tick or the break', () => {
    const h = habit('2026-12-01', ['2026-12-01', '2026-12-03']);
    expect(habitStats(h, '2026-12-02').held).toBe(false);
    expect(habitStats(h, '2026-12-03').held).toBe(false);
    expect(habitStats(h, '2026-12-05').held).toBe(true);
    expect(habitStats(h, '2026-12-06')).toMatchObject({ held: false, current: 0 });
  });

  it('spends no freeze when there is no streak to protect', () => {
    const s = habitStats(habit('2026-12-01', ['2026-12-10', '2026-12-12']), '2026-12-12');
    expect(s.current).toBe(2);
    expect([...s.frozen]).toEqual(['2026-12-11']);
  });

  it('a back-dated tick hands its freeze to a later miss', () => {
    const missed = ['2026-12-05', '2026-12-10', '2026-12-15'];
    const all = range('2026-12-01', '2026-12-20');
    const s = habitStats(habit('2026-12-01', without(all, missed[1], missed[2])), '2026-12-20');
    expect(s.current).toBe(18);
    expect([...s.frozen]).toEqual(['2026-12-10', '2026-12-15']);
  });

  it('days before creation are never missed, but back-dated ticks there count', () => {
    const s = habitStats(habit('2026-12-10', ['2026-12-05', '2026-12-10']), '2026-12-10');
    expect(s).toMatchObject({ current: 2, completion: 100 });
    expect(s.frozen.size).toBe(0);
  });

  it('ignores logs after today and honours the freeze count', () => {
    const h = habit('2026-12-01', ['2026-12-01', '2026-12-03', '2026-12-09']);
    expect(habitStats(h, '2026-12-03')).toMatchObject({ current: 2, best: 2 });
    expect(habitStats(h, '2026-12-03', 0)).toMatchObject({ current: 1, best: 1 });
  });

  it('completion looks at the last 30 days only', () => {
    const h = habit('2026-10-01', range('2026-12-07', '2026-12-21'));
    // window 23 Nov – 22 Dec, today open: 15 of 29
    expect(habitStats(h, '2026-12-22').completion).toBe(52);
  });
});

it('weekdays: off days neither break nor extend the streak', () => {
  const schedule = { kind: 'weekdays' as const, days: [1, 3, 5] };
  const h = habit('2026-12-07', ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-11'], {
    schedule,
  });
  expect(habitStats(h, '2026-12-13')).toMatchObject({ current: 3, completion: 100 });
});

describe('habitStats: times per week', () => {
  // Mondays: 30 Nov, 7, 14, 21 Dec 2026
  it('counts weeks that met the target; the running week is not missed yet', () => {
    const h = habit(
      '2026-11-30',
      ['2026-11-30', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-14'],
      times(2),
    );
    expect(habitStats(h, '2026-12-15')).toMatchObject({ current: 2, best: 2, completion: 100 });
  });

  it('a short week takes one freeze per missing time, or ends the streak', () => {
    const first = ['2026-12-07', '2026-12-08', '2026-12-09'];
    const oneShort = habitStats(
      habit('2026-12-07', [...first, '2026-12-14', '2026-12-20'], times(3)),
      '2026-12-22',
    );
    expect(oneShort).toMatchObject({ current: 1, completion: 83 });
    expect([...oneShort.frozen]).toEqual(['2026-12-19']);
    const allShort = habitStats(habit('2026-12-07', first, times(3)), '2026-12-22');
    expect(allShort).toMatchObject({ current: 0, best: 1, completion: 50 });
    expect(allShort.frozen.size).toBe(0);
  });

  it('a week across two months draws on both allowances', () => {
    // 28 Dec – 3 Jan: three missing, two from January and one from December
    const h = habit('2026-12-21', range('2026-12-21', '2026-12-23'), times(3));
    expect([...habitStats(h, '2027-01-04').frozen]).toEqual([
      '2027-01-03',
      '2027-01-02',
      '2026-12-31',
    ]);
  });

  it('the week it was created in counts if met, never as missed', () => {
    const h = habit('2026-12-11', ['2026-12-11', ...range('2026-12-14', '2026-12-16')], times(3));
    expect(habitStats(h, '2026-12-20')).toMatchObject({ current: 1, completion: 100 });
  });
});

it('heatmap: partial days stay below the full level', () => {
  const values = new Map([
    ['2026-12-14', 1],
    ['2026-12-15', 4],
    ['2026-12-16', 7],
    ['2026-12-17', 20],
  ]);
  const h = { ...habit('2026-12-14', [], { type: 'count', targetCount: 8 }), values };
  expect(habitHeat(h, '2026-12-18', 1)).toEqual([1, 2, 3, 4, 0]);
});

it.each([
  ['yes_no', null, 1],
  ['count', 8, 1],
  ['count', 50, 5],
  ['count', 10_000, 1000],
  ['duration', 3, 3],
  ['duration', 20, 5],
  ['duration', 60, 15],
] as const)('one tap of %s %s adds %s', (type, targetCount, step) =>
  expect(habitStep({ type, targetCount })).toBe(step),
);

it('calendar helpers: Monday-first weeks and months, leap February included', () => {
  expect(weekOf('2026-12-22')).toEqual(range('2026-12-21', '2026-12-27'));
  const feb = monthGrid('2028-02-15'); // 1 Feb 2028 is a Tuesday
  expect(feb[0]).toBeNull();
  expect(feb[1]).toBe('2028-02-01');
  expect(feb[feb.length - 1]).toBe('2028-02-29');
  expect(feb).toHaveLength(30);
});

describe('habitProblem', () => {
  const ok: HabitInput = {
    name: 'Read 20 min',
    icon: null,
    tone: null,
    type: 'duration',
    targetCount: 20,
    schedule: { kind: 'daily' },
    reminderTime: '21:30',
    isHabitOfWeek: false,
  };
  it.each<[string, Partial<HabitInput>, string | null]>([
    ['a valid habit', {}, null],
    ['yes/no without a target', { type: 'yes_no', targetCount: null }, null],
    ['a blank name', { name: '  ' }, 'name'],
    ['a long name', { name: 'x'.repeat(61) }, 'name'],
    ['no target', { targetCount: null }, 'target'],
    ['a zero target', { targetCount: 0 }, 'target'],
    ['a fraction', { targetCount: 1.5 }, 'target'],
    ['more minutes than a day', { targetCount: 1441 }, 'target'],
    ['no weekdays', { schedule: { kind: 'weekdays', days: [] } }, 'schedule'],
    ['weekday 0', { schedule: { kind: 'weekdays', days: [0] } }, 'schedule'],
    ['8 times a week', { schedule: { kind: 'times_per_week', times: 8 } }, 'schedule'],
    ['a bad time', { reminderTime: '24:00' }, 'reminder'],
  ])('%s', (_label, p, problem) => expect(habitProblem({ ...ok, ...p })).toBe(problem));
});
