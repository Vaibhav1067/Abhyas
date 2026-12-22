/** Everything the reminder plan is decided from, read in one go. Tests pass their own db. */
import { and, desc, eq, getTableName, gte, inArray, isNotNull, isNull, min, or } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import { isSolved, LOG_STATUSES } from '@/domain/code';
import { describeAmount, nutrientsFor } from '@/domain/fuel';
import { goalDefaults, targetsFromProfile, targetsOn } from '@/domain/goals';
import type { ReminderData } from '@/domain/reminders';
import { readSettings } from '@/domain/settings';
import { dayKey, type DayKey, weekStart } from '@/utils/dates';

const { foodEntries, foods, foodServings, habitLogs, habits, problemLogs } = schema;
const { programDays, programs, rotationState, tasks, waterEntries, workouts } = schema;

/** SQL names of the tables read below: a write to any other can't change a reminder. */
export const REMINDER_TABLES: ReadonlySet<string> = new Set(
  [
    schema.settings,
    schema.profile,
    schema.dailyTargets,
    foodEntries,
    foods,
    foodServings,
    waterEntries,
    programs,
    programDays,
    rotationState,
    workouts,
    problemLogs,
    habits,
    habitLogs,
    tasks,
  ].map((t) => getTableName(t)),
);

/** "Logged lately" for the protein suggestion: this many entries back. */
const RECENT_ENTRIES = 50;

/** One default serving of each favourite and recently logged food. */
function ownFoods(d: SeedDb): ReminderData['foods'] {
  const recent = d
    .select({ id: foodEntries.foodId })
    .from(foodEntries)
    .where(and(isNotNull(foodEntries.foodId), isNull(foodEntries.deletedAt)))
    .orderBy(desc(foodEntries.day))
    .limit(RECENT_ENTRIES)
    .all()
    .flatMap((r) => (r.id ? [r.id] : []));
  const own = d
    .select()
    .from(foods)
    .where(
      and(
        eq(foods.archived, false),
        or(eq(foods.isFavorite, true), inArray(foods.id, [...new Set(recent)])),
      ),
    )
    .all();
  const servings = d
    .select()
    .from(foodServings)
    .where(
      inArray(
        foodServings.foodId,
        own.map((f) => f.id),
      ),
    )
    .all();
  return own.flatMap((f) => {
    const mine = servings.filter((x) => x.foodId === f.id);
    const serving = mine.find((x) => x.id === f.defaultServingId) ?? mine[0];
    if (!serving) return [];
    const { proteinG } = nutrientsFor(f, serving.grams);
    return [{ name: f.name, amount: describeAmount(1, serving.label, serving.grams), proteinG }];
  });
}

function activeProgram(d: SeedDb): ReminderData['program'] {
  const p = d.select().from(programs).where(eq(programs.isActive, true)).get();
  if (!p) return null;
  const days = d
    .select()
    .from(programDays)
    .where(eq(programDays.programId, p.id))
    .orderBy(programDays.sortOrder)
    .all();
  const state = d.select().from(rotationState).where(eq(rotationState.programId, p.id)).get();
  return {
    mode: p.mode,
    days,
    rotationIndex: (state?.currentDayOrder ?? 0) % Math.max(1, days.length),
  };
}

/** Values since Monday are enough: an X-times-a-week habit looks no further back. */
function remindedHabits(d: SeedDb, today: DayKey): ReminderData['habits'] {
  const rows = d
    .select()
    .from(habits)
    .where(and(eq(habits.archived, false), isNotNull(habits.reminderTime)))
    .all();
  const logs = d
    .select()
    .from(habitLogs)
    .where(gte(habitLogs.day, weekStart(today)))
    .all();
  return rows.map((h) => ({
    ...h,
    values: new Map(logs.filter((l) => l.habitId === h.id).map((l) => [l.day, l.value])),
  }));
}

export function readReminderData(d: SeedDb, now: number): ReminderData {
  const today = dayKey(now);
  const settings = readSettings(d.select().from(schema.settings).all());
  const profile = d.select().from(schema.profile).get();
  const goals =
    targetsOn(d.select().from(schema.dailyTargets).all(), today) ?? targetsFromProfile(profile);
  const eaten = d
    .select({ g: foodEntries.proteinG })
    .from(foodEntries)
    .where(and(eq(foodEntries.day, today), isNull(foodEntries.deletedAt)))
    .all();
  const drunk = d
    .select({ ml: waterEntries.ml })
    .from(waterEntries)
    .where(and(eq(waterEntries.day, today), isNull(waterEntries.deletedAt)))
    .all();
  // distinct problems, each on the day it was first solved
  const solved = d
    .select({ day: min(problemLogs.day) })
    .from(problemLogs)
    .where(
      and(
        inArray(problemLogs.status, LOG_STATUSES.filter(isSolved)),
        isNull(problemLogs.deletedAt),
      ),
    )
    .groupBy(problemLogs.problemId)
    .all();
  return {
    settings,
    proteinGoalG: goals.proteinGoalG,
    proteinG: eaten.reduce((sum, e) => sum + e.g, 0),
    foods: ownFoods(d),
    waterGoalMl: goals.waterGoalMl,
    waterMl: drunk.reduce((sum, e) => sum + e.ml, 0),
    program: activeProgram(d),
    overrides: settings.trainPlan.overrides,
    trainedToday: d
      .select({ id: workouts.programDayId })
      .from(workouts)
      .where(and(eq(workouts.day, today), isNull(workouts.deletedAt)))
      .all()
      .map((w) => w.id),
    dsa: {
      solved: settings.dsaSolvedBefore + solved.length,
      solvedToday: solved.filter((r) => r.day === today).length,
      target: profile?.dsaTarget ?? goalDefaults.dsaTarget,
      targetDay: profile?.dsaTargetDate ?? goalDefaults.dsaTargetDate,
    },
    habits: remindedHabits(d, today),
    tasks: d
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.isDeadline, true),
          isNull(tasks.completedAt),
          isNull(tasks.deletedAt),
          gte(tasks.dueDay, today),
        ),
      )
      .all(),
  };
}
