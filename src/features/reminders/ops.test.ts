import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { SEED_FOOD } from '@/db/seed/foods';
import { runSeeds } from '@/db/seed/runner';
import { planReminders } from '@/domain/reminders';
import { addWater, logFood, logQuickProtein } from '@/features/fuel/ops';
import { setSetting } from '@/features/settings/ops';
import { addDays, parseDay } from '@/utils/dates';

import { readReminderData, REMINDER_TABLES } from './ops';

const TODAY = '2026-12-22';
const NOW = parseDay(TODAY).setHours(7, 30);

function freshDb() {
  const db = drizzle(new Database(':memory:'), { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  runSeeds(db);
  return db;
}

it('reads an empty app without suggesting any bundled food', () => {
  const d = readReminderData(freshDb(), NOW);
  expect(d).toMatchObject({ proteinG: 0, waterMl: 0, foods: [], program: null, tasks: [] });
  expect(planReminders(d, NOW)).toEqual([]);
  expect(REMINDER_TABLES.has('food_entries')).toBe(true);
});

it('reads today’s logs, own foods, first solves, habits and open deadlines', () => {
  const db = freshDb();
  setSetting(db, 'onboarded', true);
  setSetting(db, 'dsaSolvedBefore', 10);
  const egg = db.select().from(schema.foods).where(eq(schema.foods.id, SEED_FOOD.egg)).get();
  logFood(db, {
    day: addDays(TODAY, -1),
    mealSlot: 'lunch',
    foodId: SEED_FOOD.egg,
    servingId: egg?.defaultServingId ?? '',
    quantity: 3,
  });
  logQuickProtein(db, { day: TODAY, mealSlot: 'lunch', proteinG: 20, label: null });
  addWater(db, TODAY, 250);

  const [p, q] = db.select().from(schema.problems).limit(2).all();
  const log = (problemId: string, day: string, status: 'solved_alone' | 'attempted') =>
    db.insert(schema.problemLogs).values({ problemId, day, status }).run();
  log(p.id, addDays(TODAY, -2), 'solved_alone');
  log(p.id, TODAY, 'solved_alone'); // a re-solve is not a new one
  log(q.id, addDays(TODAY, -2), 'attempted');
  log(q.id, TODAY, 'solved_alone');

  db.insert(schema.habits)
    .values([
      {
        id: 'on',
        name: 'Read',
        type: 'yes_no',
        schedule: { kind: 'daily' },
        reminderTime: '20:00',
      },
      { id: 'off', name: 'Walk', type: 'yes_no', schedule: { kind: 'daily' } },
    ])
    .run();
  db.insert(schema.habitLogs).values({ habitId: 'on', day: TODAY, value: 1 }).run();
  db.insert(schema.tasks)
    .values([
      { id: 'open', title: 'DBMS', dueDay: '2026-12-24', isDeadline: true },
      { id: 'done', title: 'OS', dueDay: '2026-12-24', isDeadline: true, completedAt: 1 },
    ])
    .run();

  const d = readReminderData(db, NOW);
  expect(d).toMatchObject({ proteinG: 20, waterMl: 250 });
  expect(d.foods).toEqual([expect.objectContaining({ name: egg?.name })]);
  expect(d.foods[0].proteinG).toBeGreaterThan(0);
  expect(d.dsa).toMatchObject({ solved: 12, solvedToday: 1 });
  expect(d.habits.map((h) => [h.id, h.values.get(TODAY)])).toEqual([['on', 1]]);
  expect(d.tasks.map((t) => t.id)).toEqual(['open']);
  expect(planReminders(d, NOW).some((r) => r.title === 'DBMS')).toBe(true);
});
