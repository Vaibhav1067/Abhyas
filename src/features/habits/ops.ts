/**
 * Habit writes against any synchronous Drizzle db: expo-sqlite in the app (bound in repo.ts),
 * better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { and, eq, max } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import { type HabitInput, habitProblem } from '@/domain/habits';
import type { DayKey } from '@/utils/dates';
import { newId } from '@/utils/ids';

type SyncDb = SeedDb;
type Tx = Parameters<Parameters<SyncDb['transaction']>[0]>[0];

const { habits, habitLogs } = schema;

function moveHabitOfWeek(tx: Tx, id: string | null) {
  tx.update(habits).set({ isHabitOfWeek: false }).where(eq(habits.isHabitOfWeek, true)).run();
  if (id) tx.update(habits).set({ isHabitOfWeek: true }).where(eq(habits.id, id)).run();
}

/** Creates (no id) or edits a habit; new ones go last. Flagging it takes the flag off any other. */
export function saveHabit(d: SyncDb, v: HabitInput, habitId?: string): string {
  const problem = habitProblem(v);
  if (problem) throw new Error(`invalid habit: ${problem}`);
  const values = {
    name: v.name.trim(),
    icon: v.icon,
    tone: v.tone,
    type: v.type,
    targetCount: v.type === 'yes_no' ? null : v.targetCount,
    schedule: v.schedule,
    reminderTime: v.reminderTime,
    isHabitOfWeek: v.isHabitOfWeek,
  };
  return d.transaction((tx) => {
    const id = habitId ?? newId();
    if (habitId) {
      if (!tx.select({ id: habits.id }).from(habits).where(eq(habits.id, habitId)).get())
        throw new Error('unknown habit');
      tx.update(habits).set(values).where(eq(habits.id, habitId)).run();
    } else {
      const last = tx
        .select({ o: max(habits.sortOrder) })
        .from(habits)
        .get();
      tx.insert(habits)
        .values({ id, ...values, sortOrder: (last?.o ?? -1) + 1 })
        .run();
    }
    if (v.isHabitOfWeek) moveHabitOfWeek(tx, id);
    return id;
  });
}

/**
 * Archive (history is kept) or restore. The habit-of-the-week flag stays, so Undo brings it back
 * unless another habit took it meanwhile.
 */
export function setHabitArchived(d: SyncDb, id: string, archived: boolean) {
  d.update(habits).set({ archived }).where(eq(habits.id, id)).run();
}

/** Sets a day's value (1 for yes/no, a count, or minutes); 0 deletes the row. */
export function logHabit(d: SyncDb, habitId: string, day: DayKey, value: number) {
  if (!Number.isInteger(value) || value < 0) throw new Error(`invalid habit value: ${value}`);
  if (value === 0) {
    d.delete(habitLogs)
      .where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.day, day)))
      .run();
    return;
  }
  d.insert(habitLogs)
    .values({ habitId, day, value })
    .onConflictDoUpdate({
      target: [habitLogs.habitId, habitLogs.day],
      set: { value, updatedAt: Date.now() },
    })
    .run();
}

/**
 * Adds `by` to a day's value, reading the current one from the db so quick taps never get lost.
 * Adding stops at `cap`, taking away at 0. Returns the new value.
 */
export function stepHabit(
  d: SyncDb,
  habitId: string,
  day: DayKey,
  by: number,
  cap: number,
): number {
  const row = d
    .select({ value: habitLogs.value })
    .from(habitLogs)
    .where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.day, day)))
    .get();
  const now = row?.value ?? 0;
  const next = by > 0 ? Math.max(now, Math.min(cap, now + by)) : Math.max(0, now + by);
  logHabit(d, habitId, day, next);
  return next;
}
