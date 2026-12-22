import { addDays, dayKey, parseDay } from '@/utils/dates';

import {
  anyReminderOn,
  HORIZON_DAYS,
  inQuiet,
  isReminderRoute,
  MAX_REMINDERS,
  planReminders,
  type ReminderData,
  type ReminderHabit,
} from './reminders';
import type { PlanDay, Program } from './schedule';
import { type NotificationPrefs, settingDefaults } from './settings';

// a Tuesday
const TODAY = '2026-12-22';
const at = (h: number, m = 0, day = TODAY) => parseDay(day).setMinutes(h * 60 + m);
const NOW = at(7, 30);

const day = (id: string, sortOrder: number, p: Partial<PlanDay> = {}): PlanDay => ({
  id,
  name: id,
  kind: 'workout',
  weekday: null,
  sortOrder,
  ...p,
});
const FIXED: Program = {
  mode: 'fixed_weekdays',
  days: [day('Push', 0, { weekday: 2 }), day('Off', 1, { weekday: 3, kind: 'rest' })],
  rotationIndex: 0,
};
const rotation = (rotationIndex: number): Program => ({
  mode: 'rotation',
  days: [day('Push', 0), day('Pull', 1), day('Legs', 2)],
  rotationIndex,
});

const OFF: NotificationPrefs = {
  ...settingDefaults.notifications,
  morning: { on: false, at: 480 },
  protein: { on: false, at: 1140 },
  workout: { on: false, at: 1080 },
  dsa: { on: false, at: 1260 },
  weeklyReview: { on: false, at: 1200 },
  deadlines: { on: false },
};
const base: ReminderData = {
  settings: { onboarded: true, modules: settingDefaults.modules, notifications: OFF },
  proteinGoalG: 120,
  proteinG: 0,
  foods: [],
  waterGoalMl: 3000,
  waterMl: 0,
  program: null,
  overrides: {},
  trainedToday: [],
  dsa: { solved: 100, solvedToday: 0, target: 200, targetDay: addDays(TODAY, 49) },
  habits: [],
  tasks: [],
};
const plan = (
  prefs: Partial<NotificationPrefs>,
  p: Partial<ReminderData> = {},
  now = NOW,
  modules = settingDefaults.modules,
) =>
  planReminders(
    { ...base, ...p, settings: { onboarded: true, modules, notifications: { ...OFF, ...prefs } } },
    now,
  );
const days = (r: { at: number }[]) => r.map((x) => dayKey(x.at));
const week = Array.from({ length: HORIZON_DAYS }, (_, i) => addDays(TODAY, i));

const habit = (p: Partial<ReminderHabit> = {}): ReminderHabit => ({
  id: 'h',
  name: 'Read',
  type: 'yes_no',
  targetCount: null,
  schedule: { kind: 'daily' },
  createdAt: at(0, 0, '2026-12-01'),
  values: new Map(),
  reminderTime: '20:00',
  ...p,
});
const task = (dueDay: string, p: Partial<ReminderData['tasks'][number]> = {}) => ({
  id: 't',
  title: 'DBMS',
  dueDay,
  dueTime: null,
  isDeadline: true,
  completedAt: null,
  ...p,
});

it('quiet hours may wrap midnight; the end is not quiet; equal ends mean none', () => {
  const night = { from: 1410, to: 420 };
  expect([1409, 1410, 0, 419, 420].map((m) => inQuiet(m, night))).toEqual([
    false,
    true,
    true,
    true,
    false,
  ]);
  expect([59, 60, 300].map((m) => inQuiet(m, { from: 60, to: 300 }))).toEqual([false, true, false]);
  expect(inQuiet(60, { from: 60, to: 60 })).toBe(false);
});

it('plans nothing before onboarding or with everything off', () => {
  expect(plan({})).toEqual([]);
  const s = { ...base.settings, onboarded: false, notifications: settingDefaults.notifications };
  expect(planReminders({ ...base, settings: s }, NOW)).toEqual([]);
});

describe('morning plan', () => {
  const morning = { on: true, at: 480 };
  it('sums up the day, a rest day, and only deadlines left in that week', () => {
    const r = plan(
      { morning },
      {
        program: FIXED,
        tasks: [
          task(TODAY),
          task('2026-12-27'),
          task('2026-12-28'),
          task('2026-12-26', { completedAt: 1 }),
        ],
      },
    );
    expect(r).toHaveLength(HORIZON_DAYS);
    expect(r[0].body).toBe('Push · 120 g protein · 2 problems · 2 deadlines this week');
    expect(r[1].body).toBe('Rest day · 120 g protein · 3 problems · 1 deadline this week');
  });
  it('skips today once its time has passed, and leaves hidden modules out', () => {
    expect(days(plan({ morning }, {}, at(8)))).toEqual(week.slice(1));
    const none = { gym: false, protein: false, dsa: false, habits: true, deadlines: false };
    const [first] = plan({ morning }, { program: FIXED, tasks: [task(TODAY)] }, NOW, none);
    expect(first.body).toBe('Nothing planned yet. Have a look at your day.');
  });
});

describe('protein nudge', () => {
  const protein = { on: true, at: 1140 };
  it('fires under 60% of the goal only; later days assume nothing logged', () => {
    expect(days(plan({ protein }, { proteinG: 71.4 }))).toEqual(week);
    // reads as 72 of 120
    expect(days(plan({ protein }, { proteinG: 71.6 }))).toEqual(week.slice(1));
  });
  it('suggests the best of the user’s own foods, or nothing', () => {
    const foods = [
      { name: 'Egg', amount: '1 egg', proteinG: 6 },
      { name: 'Paneer bhurji', amount: '1 katori', proteinG: 26 },
    ];
    const r = plan({ protein }, { proteinG: 64, foods });
    expect(r[0].body).toBe(
      '64 g so far, of 120 g. Paneer bhurji (1 katori) would bring you to 90 g.',
    );
    expect(plan({ protein }, { proteinG: 64 })[0].body).toBe('64 g so far, of 120 g.');
    expect(plan({ protein })[0].body).toBe('Nothing logged yet. Your goal is 120 g.');
  });
});

describe('water', () => {
  const times = (quiet: NotificationPrefs['quiet'], everyHours: number) =>
    plan({ water: { on: true, everyHours }, quiet }, {}, at(0))
      .filter((r) => dayKey(r.at) === TODAY)
      .map((r) => new Date(r.at).toTimeString().slice(0, 5));
  it('every N hours while awake, also past midnight or without quiet hours', () => {
    expect(times({ from: 1410, to: 420 }, 5)).toEqual(['12:00', '17:00', '22:00']);
    expect(times({ from: 120, to: 600 }, 5)).toEqual(['01:00', '15:00', '20:00']);
    expect(times({ from: 0, to: 0 }, 5)).toEqual(['12:00', '17:00', '22:00']);
  });
  it('stops for today once the goal is met', () => {
    const r = plan({ water: { on: true, everyHours: 5 } }, { waterMl: 3000 });
    expect(days(r)).not.toContain(TODAY);
  });
});

describe('workout', () => {
  const workout = { on: true, at: 1080 };
  it('training days only, dropped once trained, moved by overrides', () => {
    expect(days(plan({ workout }, { program: FIXED }))).toEqual([TODAY]);
    expect(plan({ workout }, { program: FIXED, trainedToday: [null] })).toEqual([]);
    const walk = { ...FIXED, days: [day('Walk', 0, { weekday: 2, kind: 'active_recovery' })] };
    expect(plan({ workout }, { program: walk })).toEqual([]);
    const moved = plan(
      { workout },
      {
        program: FIXED,
        overrides: {
          [TODAY]: { kind: 'rest' },
          '2026-12-23': { kind: 'day', programDayId: 'Push' },
        },
      },
    );
    expect(days(moved)).toEqual(['2026-12-23']);
  });
  it('a rotation waits at its first undone workout, and moves on once today is settled', () => {
    const titles = (p: Partial<ReminderData>) =>
      plan({ workout }, p)
        .slice(0, 2)
        .map((r) => [dayKey(r.at), r.title]);
    expect(titles({ program: rotation(0) })).toEqual([
      [TODAY, 'Push today'],
      ['2026-12-23', 'Push today'],
    ]);
    const next = ['2026-12-23', 'Pull today'];
    expect(titles({ program: rotation(1), trainedToday: ['Push'] })[0]).toEqual(next);
    expect(titles({ program: rotation(1), overrides: { [TODAY]: { kind: 'skip' } } })[0]).toEqual(
      next,
    );
    expect(titles({ program: rotation(1), overrides: { [TODAY]: { kind: 'rest' } } })[0]).toEqual(
      next,
    );
  });
  it('only leading rest days of a rotation pass by themselves', () => {
    const off = (id: string, i: number) => day(id, i, { kind: 'rest' });
    const program: Program = {
      mode: 'rotation',
      days: [day('Push', 0), off('Off', 1), off('Off 2', 2), day('Pull', 3), off('Off 3', 4)],
      rotationIndex: 1,
    };
    const planned = (p: Partial<ReminderData>) =>
      plan({ workout }, { program, ...p }).map((r) => [dayKey(r.at), r.title]);
    const pull = (from: number) => week.slice(from).map((d) => [d, 'Pull today']);
    expect(planned({})).toEqual(pull(2));
    // Push was done today, so the first rest day is tomorrow
    expect(planned({ trainedToday: ['Push'] })).toEqual(pull(3));
  });
});

describe('DSA', () => {
  const dsa = { on: true, at: 1260 };
  const goal = (p: Partial<ReminderData['dsa']>) => ({ dsa: { ...base.dsa, ...p } });
  it('says what is left today and stops for today once the target is met', () => {
    expect(plan({ dsa })[0].title).toBe('2 problems to go');
    expect(plan({ dsa }, goal({ solved: 101, solvedToday: 1 }))[0].title).toBe('1 problem to go');
    expect(days(plan({ dsa }, goal({ solved: 102, solvedToday: 2 })))).toEqual(week.slice(1));
  });
  it('never fires once the goal is reached, and asks for one a day past the date', () => {
    expect(plan({ dsa }, goal({ solved: 200 }))).toEqual([]);
    const late = plan({ dsa }, goal({ targetDay: '2026-12-01' }));
    expect(new Set(late.map((r) => r.title))).toEqual(new Set(['1 problem to go']));
  });
});

describe('habits', () => {
  it('due days only, dropped once done, none without a time', () => {
    expect(days(plan({}, { habits: [habit()] }))).toEqual(week);
    const done = habit({ values: new Map([[TODAY, 1]]) });
    expect(days(plan({}, { habits: [done] }))).toEqual(week.slice(1));
    const weekdays = habit({ schedule: { kind: 'weekdays', days: [3] } });
    expect(days(plan({}, { habits: [weekdays] }))).toEqual(['2026-12-23']);
    expect(plan({}, { habits: [habit({ reminderTime: null })] })).toEqual([]);
  });
  it('an X-times-a-week habit rests until Monday once the week is met', () => {
    const h = habit({
      schedule: { kind: 'times_per_week', times: 2 },
      values: new Map([
        ['2026-12-21', 1],
        [TODAY, 1],
      ]),
    });
    expect(days(plan({}, { habits: [h] }))).toEqual(['2026-12-28']);
  });
  it('stays silent in quiet hours and with the module off', () => {
    expect(plan({}, { habits: [habit({ reminderTime: '23:45' })] })).toEqual([]);
    const modules = { ...settingDefaults.modules, habits: false };
    expect(plan({}, { habits: [habit()] }, NOW, modules)).toEqual([]);
  });
});

it('deadlines remind 3 days before, 1 day before and that morning, within the horizon', () => {
  const r = plan(
    { deadlines: { on: true } },
    { tasks: [task('2026-12-25', { dueTime: '17:00' }), task('2027-01-02', { id: 'far' })] },
  );
  expect(r.map((x) => [dayKey(x.at), x.body])).toEqual([
    [TODAY, 'Due in 3 days, 17:00'],
    ['2026-12-24', 'Due tomorrow, 17:00'],
    ['2026-12-25', 'Due today, 17:00'],
  ]);
});

it('the weekly review comes on Sunday only', () => {
  const r = plan({ weeklyReview: { on: true, at: 1200 } });
  expect(days(r)).toEqual(['2026-12-27']);
  expect(r[0].route).toBe('/insights/review?week=2026-12-21');
});

it('caps the list by dropping the furthest water first, with unique keys and known routes', () => {
  const others = plan(settingDefaults.notifications, { tasks: [task('2026-12-27')] });
  const r = plan(
    { ...settingDefaults.notifications, water: { on: true, everyHours: 1 } },
    { tasks: [task('2026-12-27')] },
  );
  const water = r.filter((x) => x.key.startsWith('water-'));
  expect(r.filter((x) => !water.includes(x))).toEqual(others);
  expect(r).toHaveLength(MAX_REMINDERS);
  expect(r.map((x) => x.at)).toEqual(r.map((x) => x.at).sort((a, b) => a - b));
  expect(dayKey(r[0].at)).toBe(TODAY);
  expect(water[water.length - 1].at).toBeLessThan(at(0, 0, addDays(TODAY, 5)));
  expect(new Set(r.map((x) => x.key)).size).toBe(r.length);
  expect(r.every((x) => isReminderRoute(x.route))).toBe(true);
  expect(isReminderRoute('/settings/backup')).toBe(false);
});

it.each([
  ['/insights/review?week=2026-12-21', true],
  ['/insights/review', false],
  ['/insights/review?week=2026-12-22', false], // a Tuesday
  ['/insights/review?week=2026-02-30', false],
  ['/insights/review?week=2026-12-21&x=1', false],
  ['/insights/review?week=2026-12-21/../../settings', false],
])('isReminderRoute(%s) = %s', (route, ok) => expect(isReminderRoute(route)).toBe(ok));

it('knows whether any reminder is on for a module in use', () => {
  const all = settingDefaults.modules;
  expect(anyReminderOn(OFF, all)).toBe(false);
  const water = { ...OFF, water: { on: true, everyHours: 2 } };
  expect(anyReminderOn(water, all)).toBe(true);
  expect(anyReminderOn(water, { ...all, protein: false })).toBe(false);
});
