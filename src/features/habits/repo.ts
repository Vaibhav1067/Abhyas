/** The only door from Habit screens to the DB: live hooks + writes bound to the app db. */
import { asc } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import { habitLogs, habits } from '@/db/schema';
import type { HabitInput, HabitLite } from '@/domain/habits';
import type { DayKey } from '@/utils/dates';

import * as ops from './ops';

/** A habit with its logged values, ready for the functions in `domain/habits`. */
export type HabitRow = typeof habits.$inferSelect & HabitLite;

/** Every habit in the user's order, archived ones included. */
export function useHabits(): { habits: HabitRow[]; loaded: boolean } {
  // two queries: a live query only re-runs when its FROM table changes
  const rows = useLiveQuery(
    db.select().from(habits).orderBy(asc(habits.sortOrder), asc(habits.createdAt)),
  );
  const logs = useLiveQuery(
    db
      .select({ habitId: habitLogs.habitId, day: habitLogs.day, value: habitLogs.value })
      .from(habitLogs),
  );
  const joined = useMemo(() => {
    const byHabit = new Map<string, Map<DayKey, number>>();
    for (const l of logs.data ?? []) {
      const values = byHabit.get(l.habitId) ?? new Map<DayKey, number>();
      byHabit.set(l.habitId, values.set(l.day, l.value));
    }
    return (rows.data ?? []).map((h) => ({
      ...h,
      values: byHabit.get(h.id) ?? new Map<DayKey, number>(),
    }));
  }, [rows.data, logs.data]);
  return {
    habits: joined,
    loaded: rows.updatedAt !== undefined && logs.updatedAt !== undefined,
  };
}

export function useHabit(id: string | undefined): { habit: HabitRow | undefined; loaded: boolean } {
  const { habits: all, loaded } = useHabits();
  return { habit: id ? all.find((h) => h.id === id) : undefined, loaded };
}

export const saveHabit = (v: HabitInput, id?: string) => ops.saveHabit(db, v, id);
export const setHabitArchived = (id: string, archived: boolean) =>
  ops.setHabitArchived(db, id, archived);
export const logHabit = (habitId: string, day: DayKey, value: number) =>
  ops.logHabit(db, habitId, day, value);
export const stepHabit = (habitId: string, day: DayKey, by: number, cap: number) =>
  ops.stepHabit(db, habitId, day, by, cap);
