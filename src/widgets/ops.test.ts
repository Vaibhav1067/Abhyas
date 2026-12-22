import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { SEED_FOOD, SEED_SERVING } from '@/db/seed/foods';
import { runSeeds } from '@/db/seed/runner';
import type { HabitInput } from '@/domain/habits';
import { type AppSettings, settingDefaults } from '@/domain/settings';
import type { TaskInput } from '@/domain/tasks';
import {
  addWater,
  logFood,
  logQuickProtein,
  setEntryDeleted,
  setFavorite,
} from '@/features/fuel/ops';
import { logHabit, saveHabit, setHabitArchived } from '@/features/habits/ops';
import { saveProfile, saveSplit, setSetting } from '@/features/settings/ops';
import { saveTask, setTaskDone, setTasksDeleted } from '@/features/tasks/ops';
import { addDays, parseDay } from '@/utils/dates';

import { applyWidgetAction, readWidgetData, readWidgetLook, WIDGET_TABLES } from './ops';
import { HEAT_WEEKS } from './types';

const TODAY = '2026-12-22';
const at = (h: number, m = 0, day = TODAY) => parseDay(day).setHours(h, m);
const NOW = at(12);

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

function freshDb(onboarded = true) {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../db/migrations') });
  runSeeds(db);
  if (onboarded) setSetting(db, 'onboarded', true);
  return db;
}
type Db = ReturnType<typeof freshDb>;

const habit = (db: Db, p: Partial<HabitInput> = {}) =>
  saveHabit(db, {
    name: 'Read',
    icon: null,
    tone: null,
    type: 'yes_no',
    targetCount: null,
    schedule: { kind: 'daily' },
    reminderTime: null,
    isHabitOfWeek: false,
    ...p,
  });
const task = (db: Db, p: Partial<TaskInput>) =>
  saveTask(db, {
    title: 'Task',
    notes: '',
    categoryId: null,
    dueDay: null,
    dueTime: null,
    priority: 'med',
    isDeadline: false,
    link: '',
    subtasks: [],
    ...p,
  });
const workout = (db: Db, day: string, p: Partial<typeof schema.workouts.$inferInsert> = {}) =>
  db
    .insert(schema.workouts)
    .values({ day, startedAt: at(8, 0, day), status: 'done', ...p })
    .run();
const eat = (db: Db, day: string, proteinG: number) =>
  logQuickProtein(db, { day, mealSlot: 'lunch', proteinG, label: null });
const widgets = (db: Db, p: Partial<AppSettings['widgets']>) =>
  setSetting(db, 'widgets', { ...settingDefaults.widgets, ...p });
const only = (db: Db, ...on: (keyof AppSettings['modules'])[]) => {
  const off = { gym: false, protein: false, dsa: false, habits: false, deadlines: false };
  setSetting(db, 'modules', { ...off, ...Object.fromEntries(on.map((k) => [k, true])) });
};
/** Tuesday of the last of HEAT_WEEKS weeks */
const TODAY_AT = (HEAT_WEEKS - 1) * 7 + 1;
/** The whole grid from the days that aren't 0, keyed by days ago. */
const heat = (lit: Record<number, number>) =>
  Array.from({ length: HEAT_WEEKS * 7 }, (_, i) =>
    i > TODAY_AT ? null : (lit[TODAY_AT - i] ?? 0),
  );
const read = (db: Db, now = NOW) => {
  const data = readWidgetData(db, now);
  if (!data) throw new Error('not onboarded');
  return data;
};
const entries = (db: Db) => db.select().from(schema.foodEntries).all();
const targets = (db: Db) => db.select().from(schema.dailyTargets).all();

describe('readWidgetData', () => {
  it('is null before onboarding, and throws on a db that has no tables yet', () => {
    expect(readWidgetData(freshDb(false), NOW)).toBeNull();
    expect(() => readWidgetData(drizzle(new Database(':memory:'), { schema }), NOW)).toThrow();
  });

  it('shows a new user zeros against the default goals', () => {
    const db = freshDb();
    expect(readWidgetData(db, NOW)).toEqual({
      dateLabel: 'Tue 22 Dec',
      protein: { grams: 0, goalG: 120, fave: null },
      water: { ml: 0, goalMl: 3000 },
      // 200 problems over the 131 days to 1 May
      dsa: { solvedToday: 0, todayTarget: 2, solved: 0, target: 200, daysLeft: 131 },
      habits: [],
      gym: { running: false, week: { done: Array(7).fill(false), today: 1, session: null } },
      brief: '120 g of protein to go. Two problems.',
      streak: { key: 'gym', days: 0 },
      deadlines: { next: null },
      // no goals on record yet, so nothing to score against
      score: null,
      heat: { source: 'dsa', levels: heat({}), today: TODAY_AT },
      mochi: 'hello',
    });
    expect(readWidgetLook(db)).toEqual({ theme: 'system', look: 'app' });
    expect(WIDGET_TABLES.has('habit_logs')).toBe(true);
  });

  it('leaves out modules that are off', () => {
    const db = freshDb();
    const off = { gym: false, protein: false, dsa: false, habits: false, deadlines: false };
    setSetting(db, 'modules', off);
    expect(readWidgetData(db, NOW)).toEqual({
      dateLabel: 'Tue 22 Dec',
      protein: null,
      water: null,
      dsa: null,
      habits: null,
      gym: null,
      brief: 'A clear day.',
      streak: null,
      deadlines: null,
      score: null,
      heat: null,
      mochi: 'hello',
    });
  });

  it('reads a full day with the day’s goals, first solves and the habits in their own order', () => {
    const db = freshDb();
    saveProfile(db, { proteinGoalG: 100, waterGoalMl: 2000, dsaTarget: 50 }, addDays(TODAY, -3));
    setSetting(db, 'dsaSolvedBefore', 10);
    logQuickProtein(db, { day: TODAY, mealSlot: 'lunch', proteinG: 99.6, label: null });
    const gone = logQuickProtein(db, { day: TODAY, mealSlot: 'lunch', proteinG: 5, label: null });
    setEntryDeleted(db, [gone], true);
    logQuickProtein(db, { day: addDays(TODAY, -1), mealSlot: 'lunch', proteinG: 7, label: null });
    addWater(db, TODAY, 250);
    addWater(db, TODAY, 500);

    const [p, q] = db.select().from(schema.problems).limit(2).all();
    const log = (problemId: string, day: string, status: 'solved_alone' | 'attempted') =>
      db.insert(schema.problemLogs).values({ problemId, day, status }).run();
    log(p.id, addDays(TODAY, -2), 'solved_alone');
    log(p.id, TODAY, 'solved_alone');
    log(q.id, TODAY, 'solved_alone');

    const read = habit(db, { isHabitOfWeek: true });
    const steps = habit(db, { name: 'Pushups', type: 'count', targetCount: 100 });
    habit(db, { name: 'Sunday', schedule: { kind: 'weekdays', days: [7] } });
    setHabitArchived(db, habit(db, { name: 'Old' }), true);
    logHabit(db, read, TODAY, 1);
    logHabit(db, steps, TODAY, 20);
    db.insert(schema.workouts).values({ day: TODAY, startedAt: NOW }).run();

    expect(readWidgetData(db, NOW)).toMatchObject({
      // 99.6 g reads as 100 everywhere, so the goal counts as met
      protein: { grams: 100, goalG: 100 },
      water: { ml: 750, goalMl: 2000 },
      dsa: { solvedToday: 1, solved: 12, target: 50 },
      habits: [
        { id: read, name: 'Read', done: true, step: 1, value: 1, target: 1 },
        { id: steps, name: 'Pushups', done: false, step: 10, value: 20, target: 100 },
      ],
      gym: { running: true },
    });
  });

  it('starts from zero after midnight', () => {
    const db = freshDb();
    habit(db);
    applyWidgetAction(db, { type: 'water', ml: 250 }, at(23, 59));
    const next = at(0, 1, addDays(TODAY, 1));
    expect(readWidgetData(db, at(23, 59))?.water?.ml).toBe(250);
    expect(readWidgetData(db, next)).toMatchObject({ dateLabel: 'Wed 23 Dec', water: { ml: 0 } });
  });

  it('offers the favourite logged last, else any favourite, never an archived one', () => {
    const db = freshDb();
    const fave = () => readWidgetData(db, NOW)?.protein?.fave;
    setFavorite(db, SEED_FOOD.whey, true);
    setFavorite(db, SEED_FOOD.egg, true);
    const first = fave()?.foodId;
    expect([SEED_FOOD.egg, SEED_FOOD.whey]).toContain(first);

    // logging the other one brings it to the button, a deleted log doesn't
    const [other, serving] =
      first === SEED_FOOD.egg
        ? [SEED_FOOD.whey, SEED_SERVING.whey]
        : [SEED_FOOD.egg, SEED_SERVING.egg];
    const e = { day: TODAY, mealSlot: 'lunch' as const, foodId: other, servingId: serving };
    const id = logFood(db, { ...e, quantity: 1 });
    expect(fave()).toMatchObject({ foodId: other, grams: Math.round(entries(db)[0].proteinG) });
    setEntryDeleted(db, [id], true);
    expect(fave()?.foodId).toBe(first);

    db.update(schema.foods).set({ archived: true }).run();
    expect(fave()).toBeNull();
  });
});

describe('the gym week and its session', () => {
  const day = (name: string, weekday: number | null, kind: 'workout' | 'rest' = 'workout') => ({
    name,
    weekday,
    kind,
  });
  const session = (db: Db, now = NOW) => read(db, now).gym?.week.session;
  const fixed = (db: Db) =>
    saveSplit(
      db,
      {
        name: 'PPL',
        mode: 'fixed_weekdays',
        days: [1, 2, 3, 4, 5, 6, 7].map((n) =>
          n === 3 ? day('Rest', n, 'rest') : day(n === 2 ? 'Push' : 'Legs day', n),
        ),
      },
      addDays(TODAY, -30),
    );

  it('follows the split, then the workout itself', () => {
    const db = freshDb();
    only(db, 'gym');
    fixed(db);
    expect(session(db)).toEqual({ day: 'Push' });
    expect(read(db).brief).toBe('Push day.');
    // Wednesday is a rest day
    expect(session(db, at(12, 0, addDays(TODAY, 1)))).toBe('rest');
    expect(session(db, at(12, 0, addDays(TODAY, 2)))).toEqual({ day: 'Legs day' });

    setSetting(db, 'trainPlan', { overrides: { [TODAY]: { kind: 'skip' } }, missedHandled: null });
    expect(session(db)).toBe('skipped');
    workout(db, TODAY);
    expect(session(db)).toBe('done');
    // one left open from yesterday still runs
    workout(db, addDays(TODAY, -1), { status: 'in_progress' });
    expect(read(db).gym).toMatchObject({ running: true, week: { session: 'running' } });
  });

  it('marks this week’s finished days, not deleted, unfinished or last week’s', () => {
    const db = freshDb();
    const monday = addDays(TODAY, -1);
    workout(db, monday);
    workout(db, addDays(TODAY, -2));
    workout(db, TODAY, { deletedAt: NOW });
    const done = (now = NOW) => read(db, now).gym?.week.done;
    expect(done()).toEqual([true, false, false, false, false, false, false]);
    // still the same week a minute before next Monday, a new one a minute after
    const next = addDays(monday, 7);
    expect(done(at(0, 0, next) - 60_000)?.[0]).toBe(true);
    expect(done(at(0, 1, next))).toEqual(Array(7).fill(false));
  });

  it('passes a rotation’s rest day as Today would, without writing it', () => {
    const db = freshDb();
    const programId = saveSplit(
      db,
      { name: 'Loop', mode: 'rotation', days: [day('Upper', null), day('Rest', null, 'rest')] },
      addDays(TODAY, -9),
    );
    const since = (updatedDay: string) => {
      const row = { currentDayOrder: 1, updatedDay };
      db.insert(schema.rotationState)
        .values({ programId, ...row })
        .onConflictDoUpdate({ target: schema.rotationState.programId, set: row })
        .run();
    };
    since(addDays(TODAY, -1));
    expect(session(db)).toBe('rest');
    expect(read(db).mochi).toBe('blanket');
    since(addDays(TODAY, -2));
    expect(session(db)).toEqual({ day: 'Upper' });
    expect(db.select().from(schema.rotationState).get()).toMatchObject({ currentDayOrder: 1 });
  });
});

describe('streaks', () => {
  function busy() {
    const db = freshDb();
    saveProfile(db, { proteinGoalG: 100 }, addDays(TODAY, -5));
    [0, 1, 2].forEach((n) => eat(db, addDays(TODAY, -n), 100));
    workout(db, TODAY);
    workout(db, addDays(TODAY, -2));
    const id = habit(db);
    [0, 1, 2, 3].forEach((n) => logHabit(db, id, addDays(TODAY, -n), 1));
    return db;
  }

  it('shows the longest, or the one picked', () => {
    const db = busy();
    expect(read(db).streak).toEqual({ key: 'habits', days: 4 });
    widgets(db, { ember: 'protein' });
    expect(read(db).streak).toEqual({ key: 'protein', days: 3 });
    widgets(db, { ember: 'gym' });
    expect(read(db).streak).toEqual({ key: 'gym', days: 2 });
    widgets(db, { ember: 'dsa' });
    expect(read(db).streak).toEqual({ key: 'dsa', days: 0 });
  });

  it('leaves modules that are off out of the longest, and a picked one empty', () => {
    const db = busy();
    only(db, 'gym', 'protein');
    expect(read(db).streak).toEqual({ key: 'protein', days: 3 });
    widgets(db, { ember: 'habits' });
    expect(read(db).streak).toBeNull();
  });

  it('judges past protein days by their own goal', () => {
    const db = busy();
    saveProfile(db, { proteinGoalG: 150 }, TODAY);
    widgets(db, { ember: 'protein' });
    expect(read(db).streak).toEqual({ key: 'protein', days: 2 });
  });
});

describe('deadlines', () => {
  it('gives the first open dated task, late ones first', () => {
    const db = freshDb();
    only(db, 'deadlines');
    task(db, { title: 'Someday' });
    expect(read(db)).toMatchObject({ deadlines: { next: null }, brief: 'A clear day.' });

    const soon = task(db, { title: 'Viva', dueDay: TODAY, dueTime: '14:30' });
    task(db, { title: 'Lab', dueDay: addDays(TODAY, 3) });
    expect(read(db).deadlines).toEqual({
      next: { id: soon, title: 'Viva', state: 'today', days: 0, minutes: 150 },
    });
    expect(read(db).brief).toBe('One task due.');

    const late = task(db, { title: 'Form', dueDay: addDays(TODAY, -2) });
    expect(read(db).deadlines?.next).toMatchObject({ title: 'Form', state: 'overdue', days: 2 });
    setTasksDeleted(db, [late], true);
    setTaskDone(db, soon, true, NOW);
    expect(read(db).deadlines?.next).toMatchObject({ title: 'Lab', state: 'upcoming', days: 3 });
    // the one finished today still counts for the score
    saveProfile(db, {}, TODAY);
    expect(read(db).score).toBe(100);
  });
});

describe('the brief', () => {
  it('counts the revisits due, but not of a problem whose logs were deleted', () => {
    const db = freshDb();
    only(db, 'dsa');
    const ids = db.select().from(schema.problems).limit(3).all();
    ids.forEach(({ id: problemId }, i) => {
      db.insert(schema.problemLogs)
        .values({
          problemId,
          day: addDays(TODAY, -4),
          status: 'attempted',
          deletedAt: i === 1 ? NOW : null,
        })
        .run();
      db.insert(schema.revisitQueue)
        .values({ problemId, dueDay: i === 2 ? addDays(TODAY, 1) : TODAY })
        .run();
    });
    expect(read(db).brief).toBe('Two problems, one review.');
  });
});

describe('the score', () => {
  it('weighs what applied today, and only the modules that are on', () => {
    const db = freshDb();
    saveProfile(db, { proteinGoalG: 100 }, addDays(TODAY, -1));
    eat(db, TODAY, 50);
    habit(db);
    // protein 25 × 0.5 of (protein 25, dsa 20, habits 20); no split, no task: those drop out
    expect(read(db).score).toBe(19);
    only(db, 'protein');
    expect(read(db).score).toBe(50);
    only(db, 'gym');
    expect(read(db).score).toBeNull();
  });
});

describe('the heatmap', () => {
  it('counts every problem logged a day, up to 4, as the Code screen does', () => {
    const db = freshDb();
    const ids = db.select().from(schema.problems).limit(7).all();
    const log = (i: number, ago: number) =>
      db
        .insert(schema.problemLogs)
        .values({ problemId: ids[i].id, day: addDays(TODAY, -ago), status: 'solved_alone' })
        .run();
    [0, 1, 2, 3, 4].forEach((i) => log(i, 1));
    log(0, 0); // solved again
    log(5, 0);
    log(6, TODAY_AT + 1); // the day before the grid starts
    expect(read(db).heat).toEqual({ source: 'dsa', levels: heat({ 0: 2, 1: 4 }), today: TODAY_AT });
  });

  it('lights the days with a finished workout', () => {
    const db = freshDb();
    widgets(db, { heat: 'gym' });
    workout(db, addDays(TODAY, -TODAY_AT));
    workout(db, TODAY);
    workout(db, addDays(TODAY, -3), { deletedAt: NOW });
    expect(read(db).heat?.levels).toEqual(heat({ 0: 4, [TODAY_AT]: 4 }));
  });

  it('shows the share of habits done, archived ones only in the past', () => {
    const db = freshDb();
    widgets(db, { heat: 'habits' });
    const [a, b, old] = ['A', 'B', 'Old'].map((name) => habit(db, { name }));
    db.update(schema.habits)
      .set({ createdAt: at(9, 0, addDays(TODAY, -3)) })
      .run();
    logHabit(db, a, TODAY, 1);
    [a, b, old].forEach((id) => logHabit(db, id, addDays(TODAY, -1), 1));
    logHabit(db, a, addDays(TODAY, -2), 1);
    setHabitArchived(db, old, true);
    // today 1 of 2 · yesterday 3 of 3 · the day before 1 of 3
    expect(read(db).heat?.levels).toEqual(heat({ 0: 2, 1: 4, 2: 2 }));
  });

  it('starts a new column on Monday and ends full on Sunday', () => {
    const db = freshDb();
    const grid = (day: string) => read(db, at(12, 0, day)).heat;
    expect(grid('2026-12-21')?.levels.filter((l) => l === null)).toHaveLength(6);
    expect(grid('2026-12-27')).toMatchObject({ today: HEAT_WEEKS * 7 - 1 });
    expect(grid('2026-12-27')?.levels).not.toContain(null);
  });

  it('is null when its module is off', () => {
    const db = freshDb();
    only(db, 'gym');
    expect(read(db).heat).toBeNull();
  });
});

it('strikes Mochi’s pose for the day', () => {
  const db = freshDb();
  expect(read(db, at(8)).mochi).toBe('sleepy');
  expect(read(db, at(22)).mochi).toBe('chai');
  const id = habit(db);
  logHabit(db, id, TODAY, 1);
  expect(read(db).mochi).toBe('sparkle');
});

it('writes nothing while reading', () => {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../db/migrations') });
  runSeeds(db);
  setSetting(db, 'onboarded', true);
  sqlite.pragma('query_only = true');
  expect(() => read(db)).not.toThrow();
});

describe('applyWidgetAction', () => {
  it('logs protein, water and a food serving on the right day and meal, with the day’s goals', () => {
    const db = freshDb();
    applyWidgetAction(db, { type: 'protein', grams: 10 }, at(9));
    applyWidgetAction(db, { type: 'food', foodId: SEED_FOOD.egg }, at(20));
    applyWidgetAction(db, { type: 'water', ml: 250 }, NOW);
    expect(entries(db)).toEqual([
      expect.objectContaining({ day: TODAY, mealSlot: 'breakfast', proteinG: 10, foodId: null }),
      expect.objectContaining({ day: TODAY, mealSlot: 'dinner', foodId: SEED_FOOD.egg }),
    ]);
    expect(entries(db)[1]).toMatchObject({ servingId: SEED_SERVING.egg, quantity: 1 });
    expect(readWidgetData(db, NOW)?.water?.ml).toBe(250);
    expect(targets(db)).toEqual([expect.objectContaining({ day: TODAY, proteinGoalG: 120 })]);
  });

  it('sets a yes/no habit to the state asked for and steps a counted one up to its target', () => {
    const db = freshDb();
    const read = habit(db);
    const walk = habit(db, { type: 'duration', targetCount: 25 });
    const value = (id: string) => readWidgetData(db, NOW)?.habits?.find((h) => h.id === id)?.value;
    const tap = (habitId: string, done = true) =>
      applyWidgetAction(db, { type: 'habit', habitId, done }, NOW);

    tap(read);
    expect(value(read)).toBe(1);
    // an impatient second tap, sent before the widget could redraw
    tap(read);
    expect(value(read)).toBe(1);
    tap(read, false);
    expect(value(read)).toBe(0);

    const seen = Array.from({ length: 6 }, () => (tap(walk), value(walk)));
    expect(seen).toEqual([5, 10, 15, 20, 25, 25]);
  });

  it('counts both taps of a double tap', () => {
    const db = freshDb();
    applyWidgetAction(db, { type: 'protein', grams: 10 }, NOW);
    applyWidgetAction(db, { type: 'protein', grams: 10 }, NOW);
    expect(readWidgetData(db, NOW)?.protein?.grams).toBe(20);
  });

  it.each([
    undefined,
    null,
    'water',
    {},
    { type: 'drop' },
    { type: 'open', path: '/' },
    { type: 'protein' },
    { type: 'protein', grams: '10' },
    { type: 'protein', grams: -5 },
    { type: 'protein', grams: NaN },
    { type: 'water', ml: 1e9 },
    { type: 'food', foodId: 'gone' },
    { type: 'habit', habitId: 'gone', done: true },
    { type: 'habit', habitId: 'no state' },
    { type: 'habit', habitId: 7, done: true },
  ])('ignores %j', (action) => {
    const db = freshDb();
    expect(() => applyWidgetAction(db, action, NOW)).not.toThrow();
    expect(entries(db)).toEqual([]);
    expect(db.select().from(schema.waterEntries).all()).toEqual([]);
    expect(db.select().from(schema.habitLogs).all()).toEqual([]);
  });

  it('ignores archived foods and habits, and any tap before onboarding', () => {
    const db = freshDb();
    const old = habit(db);
    setHabitArchived(db, old, true);
    db.update(schema.foods).set({ archived: true }).where(eq(schema.foods.id, SEED_FOOD.egg)).run();
    applyWidgetAction(db, { type: 'habit', habitId: old, done: true }, NOW);
    applyWidgetAction(db, { type: 'food', foodId: SEED_FOOD.egg }, NOW);
    expect(entries(db)).toEqual([]);
    expect(db.select().from(schema.habitLogs).all()).toEqual([]);

    const empty = freshDb(false);
    applyWidgetAction(empty, { type: 'protein', grams: 10 }, NOW);
    expect(entries(empty)).toEqual([]);
    expect(targets(empty)).toEqual([]);
  });
});
