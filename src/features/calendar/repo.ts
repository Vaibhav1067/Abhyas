/**
 * What the calendar shows, live. One query per table for the months on the ring (the shown one and
 * its neighbours), so a page is filled before it is turned to and a turn asks for nothing.
 */
import { and, asc, between, eq, inArray, isNull, min } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import {
  addMonths,
  type CalendarData,
  type CalendarSession,
  type CalendarSolve,
  firstDay,
  lastDay,
  type MonthKey,
} from '@/domain/calendar';
import { isSolved, LOG_STATUSES } from '@/domain/code';
import { goalDefaults } from '@/domain/goals';
import { useProteinByDay } from '@/features/fuel/repo';
import { useHabitsBetween, useTargets } from '@/features/insights/repo';
import { useProfile, useSettings } from '@/features/settings/repo';
import { type TaskRow, useTasks } from '@/features/tasks/repo';
import { useActivePlan } from '@/features/train/repo';
import type { DayKey } from '@/utils/dates';

const { problemLogs, problems, programDays, workouts } = schema;

/** Rows by day, in the order they come. */
function byDay<R, V>(rows: readonly R[], dayOf: (row: R) => DayKey | null, value: (row: R) => V) {
  const out = new Map<DayKey, V[]>();
  for (const row of rows) {
    const day = dayOf(row);
    if (!day) continue;
    const list = out.get(day);
    if (list) list.push(value(row));
    else out.set(day, [value(row)]);
  }
  return out;
}

/** Finished workouts with their split day's name. */
function useSessions(from: DayKey, to: DayKey) {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({
        id: workouts.id,
        day: workouts.day,
        startedAt: workouts.startedAt,
        endedAt: workouts.endedAt,
        name: programDays.name,
      })
      .from(workouts)
      .leftJoin(programDays, eq(workouts.programDayId, programDays.id))
      .where(
        and(
          between(workouts.day, from, to),
          eq(workouts.status, 'done'),
          isNull(workouts.deletedAt),
        ),
      )
      .orderBy(asc(workouts.startedAt)),
    [from, to],
  );
  const sessions = useMemo(
    () =>
      byDay(
        data ?? [],
        (w) => w.day,
        (w): CalendarSession => ({
          id: w.id,
          name: w.name,
          minutes: Math.max(0, Math.round(((w.endedAt ?? w.startedAt) - w.startedAt) / 60_000)),
        }),
      ),
    [data],
  );
  return { sessions, loaded: updatedAt !== undefined };
}

/**
 * Every problem on the day it was first solved. The whole history, one row per problem: what a day
 * asked for depends on all that was solved before it.
 */
function useSolves() {
  const { data, updatedAt } = useLiveQuery(
    db
      // SQLite takes the other columns from the row that has the min
      .select({ day: min(problemLogs.day), logId: problemLogs.id, title: problems.title })
      .from(problemLogs)
      .innerJoin(problems, eq(problemLogs.problemId, problems.id))
      .where(
        and(
          isNull(problemLogs.deletedAt),
          inArray(problemLogs.status, LOG_STATUSES.filter(isSolved)),
        ),
      )
      .groupBy(problemLogs.problemId),
  );
  return useMemo(() => {
    const solves = byDay(
      data ?? [],
      (s) => s.day,
      ({ logId, title }): CalendarSolve => ({ logId, title }),
    );
    return {
      solves,
      solvedPerDay: new Map([...solves].map(([day, list]) => [day, list.length])),
      loaded: updatedAt !== undefined,
    };
  }, [data, updatedAt]);
}

/** Null until everything is there: the page shows plain numbers for that moment. */
export function useCalendar(month: MonthKey, today: DayKey): CalendarData<TaskRow> | null {
  const from = firstDay(addMonths(month, -1));
  const to = lastDay(addMonths(month, 1));
  const { settings, loaded: settingsLoaded } = useSettings();
  const { profile, loaded: profileLoaded } = useProfile();
  const targets = useTargets();
  const protein = useProteinByDay(from, to);
  const training = useSessions(from, to);
  const solved = useSolves();
  const habits = useHabitsBetween(from, to);
  const tasks = useTasks();
  const { program, days, rotationIndex, loaded: planLoaded } = useActivePlan();

  const loaded =
    settingsLoaded &&
    profileLoaded &&
    planLoaded &&
    [targets, protein, training, solved, habits, tasks].every((q) => q.loaded);
  const { modules, dsaSolvedBefore, trainPlan } = settings;
  const { on: goalsOn } = targets;
  const { sessions } = training;
  const { solves, solvedPerDay } = solved;
  const { overrides } = trainPlan;
  const dsaTargetDay = profile?.dsaTargetDate ?? goalDefaults.dsaTargetDate;

  return useMemo(
    () =>
      loaded
        ? {
            today,
            modules,
            goalsOn,
            protein: new Map(protein.totals.map((t) => [t.day, t.proteinG])),
            sessions,
            solves,
            solvedPerDay,
            solvedBefore: dsaSolvedBefore,
            dsaTargetDay,
            habits: habits.habits,
            program: program && {
              mode: program.mode,
              startedDay: program.startedDay,
              days,
              rotationIndex,
            },
            overrides,
            tasks: tasks.tasks,
          }
        : null,
    [
      loaded,
      today,
      modules,
      goalsOn,
      protein.totals,
      sessions,
      solves,
      solvedPerDay,
      dsaSolvedBefore,
      dsaTargetDay,
      habits.habits,
      program,
      days,
      rotationIndex,
      overrides,
      tasks.tasks,
    ],
  );
}
