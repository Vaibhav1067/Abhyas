import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { SEED_FOOD, SEED_SERVING } from '@/db/seed/foods';
import { runSeeds } from '@/db/seed/runner';
import type { HabitInput } from '@/domain/habits';
import {
  addWater,
  logFood,
  logQuickProtein,
  setEntryDeleted,
  setFavorite,
} from '@/features/fuel/ops';
import { logHabit, saveHabit, setHabitArchived } from '@/features/habits/ops';
import { saveProfile, setSetting } from '@/features/settings/ops';
import { addDays, parseDay } from '@/utils/dates';

import { applyWidgetAction, readWidgetData, readWidgetTheme, WIDGET_TABLES } from './ops';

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
      gym: { running: false },
    });
    expect(readWidgetTheme(db)).toBe('system');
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
    });
  });

  it('reads a full day with the day’s goals, first solves and undone habits first', () => {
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
        { id: steps, name: 'Pushups', done: false, step: 10, value: 20, target: 100 },
        { id: read, name: 'Read', done: true, step: 1, value: 1, target: 1 },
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
