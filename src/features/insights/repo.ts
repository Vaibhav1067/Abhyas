/**
 * The only door from Insights screens to the DB: live hooks + writes bound to the app db. Every
 * query is bounded to the days asked for, and live queries only re-run when their FROM table
 * changes, so each table that can change on its own is its own query.
 */
import { and, asc, between, desc, eq, inArray, isNull, max, min } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { isSolved, LOG_STATUSES } from '@/domain/code';
import { type DailyTargets, targetsFromProfile, targetsOn } from '@/domain/goals';
import type { ScoredHabit } from '@/domain/dayscore';
import { type DailyData, habitsPerDay, type Range } from '@/domain/insights';
import { volume } from '@/domain/lifting';
import { useFocusMinutes } from '@/features/focus/repo';
import { useProteinByDay } from '@/features/fuel/repo';
import { useWorkoutsBetween } from '@/features/train/repo';
import { type DayKey, weekStart } from '@/utils/dates';

import * as ops from './ops';

const { habits, habitLogs, problemLogs, sets, tasks, weeklyReviews, workouts } = schema;
const { workoutExercises: we, exercises } = schema;

/** The goals that applied on any day (its own snapshot, spec §12) and the first day with one. */
export function useTargets(): {
  on: (day: DayKey) => DailyTargets;
  firstDay: DayKey | null;
  loaded: boolean;
} {
  const { data, updatedAt } = useLiveQuery(
    db.select().from(schema.dailyTargets).orderBy(asc(schema.dailyTargets.day)),
  );
  return useMemo(() => {
    const snaps = data ?? [];
    return {
      on: (day: DayKey) => targetsOn(snaps, day) ?? targetsFromProfile(undefined),
      firstDay: snaps[0]?.day ?? null,
      loaded: updatedAt !== undefined,
    };
  }, [data, updatedAt]);
}

/** Problems first solved per day, over the whole history (one row per problem, however many logs). */
export function useSolvedPerDay(): { perDay: Map<DayKey, number>; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ day: min(problemLogs.day) })
      .from(problemLogs)
      .where(
        and(
          isNull(problemLogs.deletedAt),
          inArray(problemLogs.status, LOG_STATUSES.filter(isSolved)),
        ),
      )
      .groupBy(problemLogs.problemId),
  );
  const perDay = useMemo(() => {
    const out = new Map<DayKey, number>();
    for (const { day } of data ?? []) if (day) out.set(day, (out.get(day) ?? 0) + 1);
    return out;
  }, [data]);
  return { perDay, loaded: updatedAt !== undefined };
}

/** Every habit with the values that decide the days `from`–`to` (whole weeks, for X a week). */
export function useHabitsBetween(
  from: DayKey,
  to: DayKey,
): { habits: ScoredHabit[]; loaded: boolean } {
  const rows = useLiveQuery(db.select().from(habits));
  const start = weekStart(from);
  const logs = useLiveQuery(
    db
      .select({ habitId: habitLogs.habitId, day: habitLogs.day, value: habitLogs.value })
      .from(habitLogs)
      .where(between(habitLogs.day, start, to)),
    [start, to],
  );
  const last = useLiveQuery(
    db
      .select({ habitId: habitLogs.habitId, day: max(habitLogs.day) })
      .from(habitLogs)
      .groupBy(habitLogs.habitId),
  );
  const joined = useMemo(() => {
    const byHabit = new Map<string, Map<DayKey, number>>();
    for (const l of logs.data ?? []) {
      const values = byHabit.get(l.habitId) ?? new Map<DayKey, number>();
      byHabit.set(l.habitId, values.set(l.day, l.value));
    }
    const lastLogged = new Map((last.data ?? []).map((l) => [l.habitId, l.day]));
    return (rows.data ?? []).map((h) => ({
      ...h,
      lastLogged: lastLogged.get(h.id) ?? null,
      values: byHabit.get(h.id) ?? new Map<DayKey, number>(),
    }));
  }, [rows.data, logs.data, last.data]);
  return { habits: joined, loaded: [rows, logs, last].every((q) => q.updatedAt !== undefined) };
}

export function useTasksDueOn(day: DayKey) {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ dueDay: tasks.dueDay, completedAt: tasks.completedAt })
      .from(tasks)
      .where(and(eq(tasks.dueDay, day), isNull(tasks.deletedAt))),
    [day],
  );
  return { tasks: data ?? [], loaded: updatedAt !== undefined };
}

/** Sessions and kg moved per day, finished workouts only. */
function useTraining(from: DayKey, to: DayKey) {
  const { list, loaded } = useWorkoutsBetween(from, to);
  // finishing or deleting a workout only touches `workouts`, so that is checked against `list`
  const setRows = useLiveQuery(
    db
      .select({
        workoutId: we.workoutId,
        type: exercises.type,
        setType: sets.setType,
        weightKg: sets.weightKg,
        perSide: sets.perSide,
        addedOrAssistKg: sets.addedOrAssistKg,
        reps: sets.reps,
        completed: sets.completed,
      })
      .from(sets)
      .innerJoin(we, eq(sets.workoutExerciseId, we.id))
      .innerJoin(workouts, eq(we.workoutId, workouts.id))
      .innerJoin(exercises, eq(we.exerciseId, exercises.id))
      .where(
        and(
          between(workouts.day, from, to),
          eq(sets.completed, true),
          isNull(we.deletedAt),
          isNull(sets.deletedAt),
        ),
      ),
    [from, to],
  );
  return useMemo(() => {
    const dayOf = new Map(list.filter((w) => w.status === 'done').map((w) => [w.id, w.day]));
    const perDay = new Map<DayKey, number>();
    for (const day of dayOf.values()) perDay.set(day, (perDay.get(day) ?? 0) + 1);
    const kg = new Map<DayKey, number>();
    for (const s of setRows.data ?? []) {
      const day = dayOf.get(s.workoutId);
      if (day) kg.set(day, (kg.get(day) ?? 0) + volume([s], s.type));
    }
    return {
      workouts: perDay,
      volume: kg,
      loaded: loaded && setRows.updatedAt !== undefined,
    };
  }, [list, loaded, setRows.data, setRows.updatedAt]);
}

/** Everything Insights measures, per day, for one range. */
export function useDailyData(
  { from, to }: Range,
  today: DayKey,
): { data: DailyData; loaded: boolean } {
  const protein = useProteinByDay(from, to);
  const training = useTraining(from, to);
  const solved = useSolvedPerDay();
  const habitRows = useHabitsBetween(from, to);
  const focus = useFocusMinutes(from, to);
  const data = useMemo<DailyData>(
    () => ({
      protein: new Map(protein.totals.map((t) => [t.day, t.proteinG])),
      workouts: training.workouts,
      volume: training.volume,
      solved: solved.perDay,
      habits: habitsPerDay(habitRows.habits, { from, to }, today),
      focus: focus.byDay,
    }),
    [protein.totals, training, solved.perDay, habitRows.habits, focus.byDay, from, to, today],
  );
  return {
    data,
    loaded: [protein, training, solved, habitRows, focus].every((q) => q.loaded),
  };
}

export type ReviewRow = typeof weeklyReviews.$inferSelect;

/** Every saved review, newest week first. */
export function useReviews(): { reviews: ReviewRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db.select().from(weeklyReviews).orderBy(desc(weeklyReviews.weekStartDay)),
  );
  return { reviews: data ?? [], loaded: updatedAt !== undefined };
}

export const saveReview = (
  week: DayKey,
  text: ops.ReviewText,
  metrics: Record<string, number> | null,
) => ops.saveReview(db, week, text, metrics);
