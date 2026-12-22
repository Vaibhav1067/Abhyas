/**
 * What the widgets show, read in one go, and what a tap writes. Tests pass their own db.
 * Numbers go through the domain functions the Today board uses, so the two never disagree.
 */
import { and, asc, desc, eq, getTableName, gte, isNull, max, min } from 'drizzle-orm';
import { z } from 'zod';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import { solvedPerDay, solvedSplit } from '@/domain/code';
import { FOOD_LIMITS, nutrientsFor, slotForHour, sumNutrients, wholeGrams } from '@/domain/fuel';
import { goalDefaults, targetsFromProfile, targetsOn } from '@/domain/goals';
import { habitStep, habitTarget, isDone } from '@/domain/habits';
import { dailyAsk, pace } from '@/domain/pace';
import { type AppSettings, readSettings } from '@/domain/settings';
import { habitsToday } from '@/domain/today';
import { addWater, logFood, logQuickProtein } from '@/features/fuel/ops';
import { logHabit, stepHabit } from '@/features/habits/ops';
import { ensureTargets } from '@/features/settings/ops';
import { strings } from '@/strings';
import { dayKey, type DayKey, isoWeekday, parseDay, weekStart } from '@/utils/dates';

import type { WidgetData, WidgetHabit } from './types';

const { foodEntries, foods, foodServings, habitLogs, habits, problemLogs, problems } = schema;
const { waterEntries, workouts } = schema;

/** SQL names of the tables read below: a write to any other can't change a widget. */
export const WIDGET_TABLES: ReadonlySet<string> = new Set(
  [
    schema.settings,
    schema.profile,
    schema.dailyTargets,
    foodEntries,
    foods,
    foodServings,
    waterEntries,
    problemLogs,
    problems,
    habits,
    habitLogs,
    workouts,
  ].map((t) => getTableName(t)),
);

const settingsOf = (d: SeedDb): AppSettings => readSettings(d.select().from(schema.settings).all());

export const readWidgetTheme = (d: SeedDb) => settingsOf(d).theme;

/** "Tue 22 Dec" */
function dateLabel(day: DayKey): string {
  const at = parseDay(day);
  const weekday = strings.split.weekdays[isoWeekday(day) - 1];
  return `${weekday} ${at.getDate()} ${strings.fuel.months[at.getMonth()]}`;
}

/** The favourite logged last, else the first by name. */
function favourite(d: SeedDb): NonNullable<WidgetData['protein']>['fave'] {
  const row = d
    .select({ food: foods, grams: foodServings.grams })
    .from(foods)
    .innerJoin(foodServings, eq(foods.defaultServingId, foodServings.id))
    .leftJoin(foodEntries, and(eq(foodEntries.foodId, foods.id), isNull(foodEntries.deletedAt)))
    .where(and(eq(foods.isFavorite, true), eq(foods.archived, false)))
    .groupBy(foods.id)
    .orderBy(desc(max(foodEntries.createdAt)), asc(foods.name))
    .get();
  if (!row) return null;
  const { proteinG } = nutrientsFor(row.food, row.grams);
  return { foodId: row.food.id, name: row.food.name, grams: wholeGrams(proteinG) };
}

function readDsa(d: SeedDb, today: DayKey, before: number): WidgetData['dsa'] {
  const logs = d
    .select({
      problemId: problemLogs.problemId,
      day: problemLogs.day,
      status: problemLogs.status,
      confidence: problemLogs.confidence,
      createdAt: problemLogs.createdAt,
      difficulty: problems.difficulty,
    })
    .from(problemLogs)
    .innerJoin(problems, eq(problemLogs.problemId, problems.id))
    .where(isNull(problemLogs.deletedAt))
    .all();
  const profile = d.select().from(schema.profile).get();
  const first = d
    .select({ day: min(schema.dailyTargets.day) })
    .from(schema.dailyTargets)
    .get()?.day;
  const solved = before + solvedSplit(logs).total;
  const solvedToday = solvedPerDay(logs).get(today) ?? 0;
  const target = profile?.dsaTarget ?? goalDefaults.dsaTarget;
  const p = pace({
    solved,
    solvedToday,
    target,
    startDay: first && first < today ? first : today,
    startSolved: before,
    targetDay: profile?.dsaTargetDate ?? goalDefaults.dsaTargetDate,
    today,
  });
  return { solvedToday, todayTarget: dailyAsk(p), solved, target, daysLeft: p.daysLeft };
}

function readHabits(d: SeedDb, today: DayKey): WidgetHabit[] {
  // values since Monday are enough: an X-times-a-week habit looks no further back
  const logs = d
    .select()
    .from(habitLogs)
    .where(gte(habitLogs.day, weekStart(today)))
    .all();
  const all = d
    .select()
    .from(habits)
    .where(eq(habits.archived, false))
    .orderBy(asc(habits.sortOrder), asc(habits.createdAt))
    .all()
    .map((h) => ({
      ...h,
      values: new Map(logs.filter((l) => l.habitId === h.id).map((l) => [l.day, l.value])),
    }));
  const due = habitsToday(all, today);
  return (
    [...due.rows, ...due.done]
      .map((h) => ({
        id: h.id,
        name: h.name,
        done: isDone(h, today),
        step: habitStep(h),
        value: h.values.get(today) ?? 0,
        target: habitTarget(h),
      }))
      // Today keeps the habit of the week on top once done; here it makes room for the next one
      .sort((a, b) => Number(a.done) - Number(b.done))
  );
}

/** Null until onboarding is done. Throws on a db that isn't migrated yet: the caller shows null. */
export function readWidgetData(d: SeedDb, now: number): WidgetData | null {
  const { onboarded, modules: on, dsaSolvedBefore } = settingsOf(d);
  if (!onboarded) return null;
  const today = dayKey(now);
  const goals =
    targetsOn(d.select().from(schema.dailyTargets).all(), today) ??
    targetsFromProfile(d.select().from(schema.profile).get());
  const eaten = d
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.day, today), isNull(foodEntries.deletedAt)))
    .all();
  const drunk = d
    .select({ ml: waterEntries.ml })
    .from(waterEntries)
    .where(and(eq(waterEntries.day, today), isNull(waterEntries.deletedAt)))
    .all();
  const running = d
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.status, 'in_progress'), isNull(workouts.deletedAt)))
    .get();
  return {
    dateLabel: dateLabel(today),
    protein: on.protein
      ? {
          grams: wholeGrams(sumNutrients(eaten).proteinG),
          goalG: goals.proteinGoalG,
          fave: favourite(d),
        }
      : null,
    // water belongs to the protein module, as on Today
    water: on.protein
      ? { ml: drunk.reduce((sum, w) => sum + w.ml, 0), goalMl: goals.waterGoalMl }
      : null,
    dsa: on.dsa ? readDsa(d, today, dsaSolvedBefore) : null,
    habits: on.habits ? readHabits(d, today) : null,
    gym: on.gym ? { running: !!running } : null,
  };
}

const within = ([lo, hi]: readonly [number, number]) => z.number().min(lo).max(hi);
/** The taps that write. `open` never gets here: Android opens the link itself. */
const tapSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('protein'), grams: within(FOOD_LIMITS.quickProtein) }),
  z.object({ type: z.literal('food'), foodId: z.string() }),
  z.object({ type: z.literal('water'), ml: within(FOOD_LIMITS.waterMl) }),
  z.object({ type: z.literal('habit'), habitId: z.string(), done: z.boolean() }),
]);

/**
 * Writes one tap to today. `action` is whatever the home screen sent back, perhaps from a widget
 * drawn days ago: anything malformed, deleted or from before a reset does nothing.
 */
export function applyWidgetAction(d: SeedDb, action: unknown, now: number): void {
  const parsed = tapSchema.safeParse(action);
  if (!parsed.success || !settingsOf(d).onboarded) return;
  const a = parsed.data;
  const day = dayKey(now);
  const mealSlot = slotForHour(new Date(now).getHours());
  // the app may not be opened today: the day still needs its goals on record
  ensureTargets(d, day);

  if (a.type === 'protein') {
    logQuickProtein(d, { day, mealSlot, proteinG: a.grams, label: null });
  } else if (a.type === 'water') {
    addWater(d, day, a.ml, now);
  } else if (a.type === 'food') {
    const food = d
      .select()
      .from(foods)
      .where(and(eq(foods.id, a.foodId), eq(foods.archived, false)))
      .get();
    if (!food?.defaultServingId) return;
    logFood(d, { day, mealSlot, foodId: food.id, servingId: food.defaultServingId, quantity: 1 });
  } else {
    const habit = d
      .select()
      .from(habits)
      .where(and(eq(habits.id, a.habitId), eq(habits.archived, false)))
      .get();
    if (!habit) return;
    if (habit.type !== 'yes_no') {
      stepHabit(d, habit.id, day, habitStep(habit), habitTarget(habit));
      return;
    }
    logHabit(d, habit.id, day, a.done ? 1 : 0);
  }
}
