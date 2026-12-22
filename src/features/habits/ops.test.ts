import Database from 'better-sqlite3';
import { asc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import type { HabitInput } from '@/domain/habits';

import { logHabit, saveHabit, setHabitArchived, stepHabit } from './ops';

function freshDb() {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  sqlite.pragma('foreign_keys = ON');
  return db;
}
type Db = ReturnType<typeof freshDb>;

const DAY = '2026-12-19';
const input = (p: Partial<HabitInput> = {}): HabitInput => ({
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
const rows = (db: Db) =>
  db.select().from(schema.habits).orderBy(asc(schema.habits.sortOrder)).all();
const logs = (db: Db) => db.select().from(schema.habitLogs).all();
const flagged = (db: Db) =>
  rows(db)
    .filter((h) => h.isHabitOfWeek)
    .map((h) => h.id);

describe('saveHabit', () => {
  it('creates at the end and edits in place, keeping logs and order', () => {
    const db = freshDb();
    const a = saveHabit(db, input({ name: ' Read ', targetCount: 9 }));
    const b = saveHabit(db, input({ name: 'Water' }));
    logHabit(db, a, DAY, 1);
    const schedule = { kind: 'weekdays' as const, days: [1, 3] };
    saveHabit(db, input({ name: 'Read more', type: 'duration', targetCount: 20, schedule }), a);
    expect(rows(db)).toMatchObject([
      { id: a, name: 'Read more', targetCount: 20, schedule, sortOrder: 0 },
      { id: b, name: 'Water', targetCount: null, sortOrder: 1 },
    ]);
    expect(logs(db)).toHaveLength(1);
  });

  it('rejects an invalid or unknown habit without writing', () => {
    const db = freshDb();
    const a = saveHabit(db, input({ isHabitOfWeek: true }));
    expect(() => saveHabit(db, input({ name: ' ' }))).toThrow('name');
    expect(() => saveHabit(db, input({ isHabitOfWeek: true }), 'nope')).toThrow('unknown');
    expect(rows(db)).toHaveLength(1);
    expect(flagged(db)).toEqual([a]);
  });
});

it('keeps one habit of the week, whichever way it is set', () => {
  const db = freshDb();
  const a = saveHabit(db, input({ isHabitOfWeek: true }));
  const b = saveHabit(db, input({ isHabitOfWeek: true }));
  expect(flagged(db)).toEqual([b]);
  saveHabit(db, input({ isHabitOfWeek: true }), a);
  expect(flagged(db)).toEqual([a]);
  saveHabit(db, input(), a);
  expect(flagged(db)).toEqual([]);
});

it('archives and restores with history', () => {
  const db = freshDb();
  const a = saveHabit(db, input());
  logHabit(db, a, DAY, 1);
  setHabitArchived(db, a, true);
  expect(rows(db)[0].archived).toBe(true);
  setHabitArchived(db, a, false);
  expect(rows(db)[0].archived).toBe(false);
  expect(logs(db)).toHaveLength(1);
});

it('logs one row per habit per day; 0 deletes only that day', () => {
  const db = freshDb();
  const a = saveHabit(db, input({ type: 'count', targetCount: 8 }));
  const b = saveHabit(db, input());
  logHabit(db, a, DAY, 3);
  logHabit(db, a, DAY, 5);
  logHabit(db, a, '2026-12-18', 8);
  logHabit(db, b, DAY, 1);
  expect(logs(db)).toHaveLength(3);
  logHabit(db, a, DAY, 0);
  logHabit(db, a, DAY, 0);
  expect(logs(db)).toHaveLength(2);
  expect(
    db.select().from(schema.habitLogs).where(eq(schema.habitLogs.habitId, a)).all(),
  ).toMatchObject([{ day: '2026-12-18', value: 8, isFreeze: false }]);
  expect(() => logHabit(db, a, DAY, 1.5)).toThrow();
  expect(() => logHabit(db, a, DAY, -1)).toThrow();
  expect(() => logHabit(db, 'nope', DAY, 1)).toThrow();
});

it('steps a value up to the cap and back to nothing', () => {
  const db = freshDb();
  const a = saveHabit(db, input({ type: 'duration', targetCount: 12 }));
  expect([1, 2, 3].map(() => stepHabit(db, a, DAY, 5, 12))).toEqual([5, 10, 12]);
  logHabit(db, a, DAY, 30);
  expect(stepHabit(db, a, DAY, 5, 12)).toBe(30); // more than the target is kept
  logHabit(db, a, DAY, 5);
  expect(stepHabit(db, a, DAY, -5, 12)).toBe(0);
  expect(logs(db)).toHaveLength(0);
});
