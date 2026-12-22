import type { ScoredHabit } from './dayscore';
import {
  compareWeek,
  type DailyData,
  habitsPerDay,
  joinGaps,
  metricOver,
  metricsSnapshot,
  reviewWeek,
  trendBuckets,
  trendSeries,
  visibleMetrics,
  weekSpans,
} from './insights';

const TODAY = '2026-12-23'; // a Wednesday; its Monday is the 21st
const MON = '2026-12-21';
const data = (d: Partial<DailyData>): DailyData => ({
  protein: new Map(),
  workouts: new Map(),
  volume: new Map(),
  solved: new Map(),
  habits: new Map(),
  focus: new Map(),
  ...d,
});

describe('metricOver', () => {
  const range = { from: MON, to: TODAY };
  it('averages protein over logged days, leaving gaps and the unfinished today out', () => {
    const d = data({
      protein: new Map([
        [MON, 100],
        [TODAY, 10],
      ]),
    });
    expect(metricOver(d, 'protein', range, TODAY)).toBe(100);
    expect(metricOver(data({}), 'protein', range, TODAY)).toBeNull();
  });
  it('sums counts with 0 for nothing, and weighs habits by how many were due', () => {
    expect(metricOver(data({}), 'solved', range, TODAY)).toBe(0);
    const habits = new Map([
      [MON, { done: 1, of: 1 }],
      ['2026-12-22', { done: 0, of: 3 }],
    ]);
    expect(metricOver(data({ habits }), 'habits', range, TODAY)).toBe(25);
    expect(metricOver(data({}), 'habits', range, TODAY)).toBeNull();
  });
});

it('habitsPerDay: today only counts what is done, and the future is left out', () => {
  const h: ScoredHabit = {
    archived: false,
    lastLogged: null,
    type: 'yes_no',
    targetCount: null,
    schedule: { kind: 'daily' },
    createdAt: new Date(2026, 11, 22).getTime(),
    values: new Map([[TODAY, 1]]),
  };
  const range = { from: MON, to: '2026-12-25' };
  expect([...habitsPerDay([h, { ...h, values: new Map() }], range, TODAY)]).toEqual([
    ['2026-12-22', { done: 0, of: 2 }],
    [TODAY, { done: 1, of: 1 }],
  ]);
});

describe('weeks', () => {
  it('holds a running week against the same weekdays, a finished one against a full week', () => {
    expect(weekSpans(MON, TODAY)).toEqual({
      now: { from: MON, to: TODAY },
      before: { from: '2026-12-14', to: '2026-12-16' },
      partial: true,
    });
    expect(weekSpans('2026-12-14', TODAY)).toEqual({
      now: { from: '2026-12-14', to: '2026-12-20' },
      before: { from: '2026-12-07', to: '2026-12-13' },
      partial: false,
    });
    // Sunday evening, when the review is due: the week still runs
    expect(weekSpans(MON, '2026-12-27')).toMatchObject({
      now: { to: '2026-12-27' },
      before: { to: '2026-12-20' },
      partial: true,
    });
  });

  it('compares like with like across a year end', () => {
    const solved = new Map([
      ['2026-12-28', 1], // last week, Monday
      ['2027-01-01', 5], // last week, Friday: past the same weekday
      ['2027-01-05', 3],
    ]);
    const [row] = compareWeek(data({ solved }), ['solved'], '2027-01-04', '2027-01-06', MON);
    expect(row).toEqual({ key: 'solved', now: 3, before: 1 });
  });

  it('knows a real zero from a week before the app', () => {
    const d = data({ solved: new Map([[TODAY, 2]]) });
    expect(compareWeek(d, ['solved'], MON, TODAY, '2026-12-01')[0].before).toBe(0);
    expect(compareWeek(d, ['solved'], MON, TODAY, MON)[0]).toMatchObject({ now: 2, before: null });
  });

  it('on a Monday leaves the unfinished protein out instead of holding it against a full day', () => {
    const d = data({
      protein: new Map([
        [MON, 20],
        ['2026-12-14', 130],
      ]),
    });
    expect(compareWeek(d, ['protein'], MON, MON, null)[0]).toEqual({
      key: 'protein',
      now: null,
      before: 130,
    });
  });

  it('snapshots only what has a value', () => {
    const d = data({ protein: new Map([[MON, 100.26]]) });
    expect(
      metricsSnapshot(compareWeek(d, ['protein', 'habits', 'focus'], MON, TODAY, MON)),
    ).toEqual({
      protein: 100.3,
      focus: 0,
    });
  });

  it.each([
    [undefined, MON],
    ['nonsense', MON],
    ['2026-02-30', MON],
    ['2027-03-01', MON],
    ['2026-12-20', '2026-12-14'],
    ['2026-12-14', '2026-12-14'],
  ])('reviewWeek(%s) = %s', (param, week) => expect(reviewWeek(param, TODAY)).toBe(week));
});

describe('trends', () => {
  it('has 30 days, or 13 full blocks of 7 ending today', () => {
    const days = trendBuckets('30', TODAY);
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ from: '2026-11-24', to: '2026-11-24' });
    const weeks = trendBuckets('90', TODAY);
    expect(weeks).toHaveLength(13);
    expect(weeks[12]).toEqual({ from: '2026-12-17', to: TODAY });
    expect(weeks[0]).toEqual({ from: '2026-09-24', to: '2026-09-30' });
  });
  it('keeps a protein gap null and an idle day 0', () => {
    const d = data({ protein: new Map([[TODAY, 90]]) });
    const buckets = trendBuckets('30', TODAY).slice(-2);
    expect(trendSeries(d, 'protein', buckets, TODAY)).toEqual([null, 90]);
    expect(trendSeries(d, 'focus', buckets, TODAY)).toEqual([0, 0]);
  });
  it('joinGaps trims the ends and bridges the middle', () => {
    expect(joinGaps([null, 10, null, null, 40, null])).toEqual({
      start: 1,
      end: 4,
      values: [10, 20, 30, 40],
    });
    expect(joinGaps([null, null])).toBeNull();
    expect(joinGaps([5])).toEqual({ start: 0, end: 0, values: [5] });
  });
});

it('visibleMetrics follows the modules; focus stays while Plan does', () => {
  const all = { gym: true, protein: true, dsa: true, habits: true, deadlines: true };
  expect(visibleMetrics(all)).toHaveLength(6);
  expect(visibleMetrics({ ...all, gym: false, habits: false })).toEqual([
    'protein',
    'solved',
    'focus',
  ]);
  expect(visibleMetrics({ ...all, habits: false, deadlines: false })).not.toContain('focus');
});
