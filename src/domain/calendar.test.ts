import type { DayKey } from '@/utils/dates';

import {
  addMonths,
  bentoRows,
  type CalendarData,
  dayParts,
  dayRecord,
  dayTasks,
  foldAt,
  LET_GO,
  monthCount,
  monthMarks,
  mountedSheets,
  openingDay,
  pageDays,
  settle,
  sheetsOn,
  shownMonth,
  turnTo,
} from './calendar';
import type { ScoredHabit } from './dayscore';
import type { PlanDay } from './schedule';
import { EXAM_CATEGORY_ID, type TaskLite } from './tasks';

const TODAY = '2026-12-23'; // a Wednesday
const NOW = new Date(2026, 11, 23, 10).getTime();
const at = (day: DayKey, hour = 9) => new Date(`${day}T00:00:00`).getTime() + hour * 3_600_000;

type Task = TaskLite & { id: string };
const task = (id: string, p: Partial<TaskLite> = {}): Task => ({
  id,
  categoryId: null,
  dueDay: null,
  dueTime: null,
  priority: 'med',
  isDeadline: false,
  completedAt: null,
  createdAt: 0,
  ...p,
});

const week = (...rest: number[]): PlanDay[] =>
  Array.from({ length: 7 }, (_, i) => ({
    id: `d${i + 1}`,
    name: rest.includes(i + 1) ? 'Rest' : `Day ${i + 1}`,
    kind: rest.includes(i + 1) ? 'rest' : 'workout',
    weekday: i + 1,
    sortOrder: i,
  }));

const habit = (days: DayKey[], p: Partial<ScoredHabit> = {}): ScoredHabit => ({
  type: 'yes_no',
  targetCount: null,
  schedule: { kind: 'daily' },
  createdAt: at('2026-12-01'),
  values: new Map(days.map((d) => [d, 1])),
  archived: false,
  lastLogged: days.at(-1) ?? null,
  ...p,
});

const session = [{ id: 'w', name: 'Push', minutes: 50 }];

function calendar(p: Partial<CalendarData<Task>> = {}): CalendarData<Task> {
  return {
    today: TODAY,
    modules: { gym: true, protein: true, dsa: true, habits: true, deadlines: true },
    goalsOn: () => ({ proteinGoalG: 120, waterGoalMl: 3000, dsaTarget: 200 }),
    protein: new Map(),
    sessions: new Map(),
    solves: new Map(),
    solvedPerDay: new Map(),
    solvedBefore: 0,
    dsaTargetDay: '2027-05-01',
    habits: [],
    // Sundays off
    program: { mode: 'fixed_weekdays', days: week(7), rotationIndex: 0, startedDay: null },
    overrides: {},
    tasks: [],
    ...p,
  };
}

describe('months', () => {
  it('steps across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', -24)).toBe('2024-12');
  });

  it.each([
    ['2027-02', '2027-02-01', '2027-03-14'], // four weeks exactly, from a Monday
    ['2026-08', '2026-07-27', '2026-09-06'], // six weeks
    ['2028-02', '2028-01-31', '2028-03-12'], // a leap day
  ])('%s is a page of six whole weeks', (month, first, last) => {
    const days = pageDays(month);
    expect(days).toHaveLength(42);
    expect([days[0], days[41]]).toEqual([first, last]);
  });
});

describe('the parts of a day', () => {
  const FULL = '2026-12-14'; // a Monday
  const data = calendar({
    protein: new Map([
      [FULL, 119.6],
      ['2026-12-15', 119.4],
    ]),
    sessions: new Map([[FULL, session]]),
    solvedPerDay: new Map([[FULL, 2]]),
    habits: [habit([FULL])],
  });

  it('are met one by one, and a day with all of them is full', () => {
    expect(dayParts(data, FULL)).toEqual({ workout: true, protein: true, dsa: true, habits: true });
    expect(dayParts(data, '2026-12-15')).toEqual({
      workout: false,
      protein: false,
      dsa: false,
      habits: false,
    });
    const marks = monthMarks(data, '2026-12');
    expect(marks.get(FULL)).toMatchObject({ some: true, full: true });
    expect(marks.get('2026-12-15')).toMatchObject({ some: false, full: false });
  });

  it('leave out what the day did not ask for: a rest day can be full too', () => {
    const sunday = '2026-12-20';
    const rested = calendar({
      protein: new Map([[sunday, 130]]),
      solvedPerDay: new Map([[sunday, 2]]),
    });
    expect(dayParts(rested, sunday)).toEqual({ protein: true, dsa: true });
    expect(monthMarks(rested, '2026-12').get(sunday)?.full).toBe(true);
    // a workout on a rest day still gets its square
    const trained = { ...rested, sessions: new Map([[sunday, session]]) };
    expect(dayParts(trained, sunday).workout).toBe(true);
  });

  it('judge a day by the goal it had', () => {
    const raised = calendar({
      goalsOn: (d) => ({
        proteinGoalG: d < '2026-12-16' ? 100 : 160,
        waterGoalMl: 3000,
        dsaTarget: 200,
      }),
      protein: new Map([
        ['2026-12-15', 110],
        ['2026-12-16', 110],
      ]),
    });
    expect(dayParts(raised, '2026-12-15').protein).toBe(true);
    expect(dayParts(raised, '2026-12-16').protein).toBe(false);
  });

  it('count a problem solved after the target is reached, but no longer ask for one', () => {
    const done = calendar({ solvedBefore: 200, solvedPerDay: new Map([[FULL, 1]]) });
    expect(dayParts(done, FULL).dsa).toBe(true);
    expect(dayParts(done, '2026-12-15').dsa).toBeUndefined();
  });

  it('follow the modules that are on', () => {
    const modules = { gym: false, protein: true, dsa: false, habits: true, deadlines: true };
    expect(dayParts({ ...data, modules }, FULL)).toEqual({ protein: true, habits: true });
  });
});

it('a part keeps its place and takes its missing neighbour’s room', () => {
  expect(bentoRows({ workout: true, protein: true, dsa: false, habits: true })).toEqual([
    ['workout', 'protein'],
    ['dsa', 'habits'],
  ]);
  expect(bentoRows({ protein: true, dsa: false, habits: true })).toEqual([
    ['protein'],
    ['dsa', 'habits'],
  ]);
  expect(bentoRows({ dsa: true, habits: true })).toEqual([['dsa', 'habits']]);
  expect(bentoRows({})).toEqual([]);
});

describe('coming days', () => {
  const data = calendar({
    tasks: [
      task('milk', { dueDay: '2026-12-26' }),
      task('form', { dueDay: '2026-12-26', isDeadline: true, dueTime: '10:00' }),
      task('exam', { dueDay: '2026-12-26', categoryId: EXAM_CATEGORY_ID }),
      task('call', { dueDay: '2026-12-28' }),
      task('handed in', { dueDay: '2026-12-29', isDeadline: true, completedAt: NOW }),
      task('late', { dueDay: '2026-12-10', isDeadline: true }),
      task('jan', { dueDay: '2027-01-07', isDeadline: true }),
    ],
  });
  const marks = monthMarks(data, '2026-12');

  it('wear the exam first, then a deadline; a plain task is only counted', () => {
    expect(marks.get('2026-12-26')).toMatchObject({ due: 3, sticker: { id: 'exam' } });
    expect(marks.get('2026-12-28')).toMatchObject({ due: 1, sticker: null });
    expect(marks.get('2026-12-29')).toMatchObject({ due: 0, sticker: null });
    expect(marks.get('2026-12-10')).toMatchObject({ due: 0, sticker: null });
  });

  it('carry the planned session, rests and per-day changes respected', () => {
    expect(marks.get('2026-12-24')?.planned?.name).toBe('Day 4');
    expect(marks.get('2026-12-27')?.planned).toBeNull();
    expect(marks.get('2026-12-22')?.planned).toBeNull();
    const rested = calendar({ overrides: { '2026-12-24': { kind: 'rest' } } });
    expect(monthMarks(rested, '2026-12').get('2026-12-24')?.planned).toBeNull();
  });

  it('are what a coming month counts', () => {
    const january = monthMarks(data, '2027-01');
    expect(monthCount(january, '2027-01', data)).toEqual({ kind: 'due', n: 1 });
    const modules = { ...data.modules, deadlines: false };
    const off = calendar({ modules });
    expect(monthCount(monthMarks(off, '2027-01'), '2027-01', off)).toEqual({
      kind: 'planned',
      n: 26,
    });
    expect(monthCount(marks, '2026-12', data)).toEqual({ kind: 'full', n: 0 });
  });
});

it('a month opens on today, on what is due first, or on what was done last', () => {
  const data = calendar({
    protein: new Map([['2026-11-19', 140]]),
    tasks: [task('a', { dueDay: '2027-01-20' }), task('b', { dueDay: '2027-01-07' })],
  });
  const open = (month: string) => openingDay(monthMarks(data, month), month, TODAY);
  expect(open('2026-12')).toBe(TODAY);
  expect(open('2027-01')).toBe('2027-01-07');
  expect(open('2027-02')).toBe('2027-02-01');
  expect(open('2026-11')).toBe('2026-11-19');
  expect(open('2026-10')).toBe('2026-10-31');
});

describe('the agenda', () => {
  const tasks = [
    task('late', { dueDay: '2026-12-21' }),
    task('now', { dueDay: TODAY }),
    task('ticked', { dueDay: '2026-12-30', completedAt: at(TODAY) }),
    task('soon', { dueDay: '2026-12-26' }),
    task('someday'),
    ...['01', '02', '03'].map((d) => task(`jan ${d}`, { dueDay: `2027-01-${d}` })),
  ];
  const ids = (list: Task[]) => list.map((t) => t.id);

  it('today lists the late, the due and what was ticked today', () => {
    const { list, next } = dayTasks(tasks, TODAY, TODAY, NOW);
    expect(ids(list)).toEqual(['late', 'now', 'ticked']);
    expect(next).toEqual([]);
  });

  it('an empty today shows the next few dated ones', () => {
    const { list, next } = dayTasks(tasks.slice(2), TODAY, TODAY, NOW);
    expect(ids(list)).toEqual(['ticked']);
    expect(ids(next)).toEqual(['soon', 'jan 01', 'jan 02']);
  });

  it('any other day lists its own, ticked or not', () => {
    expect(ids(dayTasks(tasks, '2026-12-30', TODAY, NOW).list)).toEqual(['ticked']);
    expect(ids(dayTasks(tasks, '2026-12-21', TODAY, NOW).list)).toEqual(['late']);
  });

  it('a past day tells only what exists', () => {
    const data = calendar({
      sessions: new Map([['2026-12-14', session]]),
      protein: new Map([['2026-12-14', 92.4]]),
      habits: [habit(['2026-12-14']), habit([])],
    });
    expect(dayRecord(data, '2026-12-14')).toEqual({
      sessions: session,
      protein: { grams: 92, goal: 120 },
      solves: [],
      habits: { done: 1, of: 2 },
    });
    expect(dayRecord(data, '2026-12-15')).toEqual({
      sessions: [],
      protein: null,
      solves: [],
      habits: null,
    });
  });
});

describe('turning pages', () => {
  const mounted = (s: Parameters<typeof mountedSheets>[0]) =>
    mountedSheets(s).map((x) => `${x.at} ${x.month}`);

  it('keeps both neighbours ready, later months lower', () => {
    expect(mounted(sheetsOn('2026-12'))).toEqual(['1 2027-01', '0 2026-12', '-1 2026-11']);
  });

  it('turns on from a turn that is not over, and back', () => {
    const twice = turnTo(turnTo(sheetsOn('2026-12'), '2027-01'), '2027-02');
    expect(mounted(twice)).toEqual(['2 2027-02', '1 2027-01', '0 2026-12']);
    expect(mounted(settle(twice))).toEqual(['3 2027-03', '2 2027-02', '1 2027-01']);
    const back = turnTo(turnTo(sheetsOn('2026-12'), '2027-01'), '2026-12');
    expect([back.at, shownMonth(back)]).toEqual([0, '2026-12']);
  });

  it('reaches a far month in one turn', () => {
    const far = turnTo(sheetsOn('2026-04'), '2026-12');
    expect(mounted(far)).toEqual(['1 2026-12', '0 2026-04']);
    expect(mounted(settle(far))).toEqual(['2 2027-01', '1 2026-12', '0 2026-11']);
    expect(turnTo(far, '2026-12')).toBe(far);
  });

  it('folds from the bottom edge to the ring, then leaves', () => {
    expect(foldAt(0, 340, 150)).toBe(340);
    expect(foldAt(LET_GO / 2, 340, 150)).toBeCloseTo(170);
    expect(foldAt(LET_GO, 340, 150)).toBeCloseTo(0);
    expect(foldAt(1, 340, 150)).toBeCloseTo(-150);
  });
});
