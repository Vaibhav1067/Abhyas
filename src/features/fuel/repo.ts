/** The only door from Fuel screens to the DB: live hooks + writes bound to the app db. */
import { and, asc, desc, eq, gte, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo, useState } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { SEED_FOOD, SEED_SERVING } from '@/db/seed/foods';
import type { FoodInput, MealSlot, ServingLite } from '@/domain/fuel';
import { targetsFromProfile, targetsOn } from '@/domain/goals';
import type { DayKey } from '@/utils/dates';

import * as ops from './ops';

export type FoodRow = typeof schema.foods.$inferSelect & { servings: ServingLite[] };

/** Every food not archived, with its servings, by name. Small (≈60 + custom), searched in memory. */
export function useFoods(): { foods: FoodRow[]; loaded: boolean } {
  const foods = useLiveQuery(
    db
      .select()
      .from(schema.foods)
      .where(eq(schema.foods.archived, false))
      .orderBy(asc(schema.foods.name)),
  );
  const servings = useLiveQuery(
    db.select().from(schema.foodServings).orderBy(asc(schema.foodServings.grams)),
  );
  const rows = useMemo(() => {
    const byFood = new Map<string, ServingLite[]>();
    for (const s of servings.data ?? []) {
      const list = byFood.get(s.foodId) ?? [];
      list.push({ id: s.id, label: s.label, grams: s.grams });
      byFood.set(s.foodId, list);
    }
    return (foods.data ?? []).map((f) => ({ ...f, servings: byFood.get(f.id) ?? [] }));
  }, [foods.data, servings.data]);
  return { foods: rows, loaded: foods.updatedAt !== undefined && servings.updatedAt !== undefined };
}

/** Ids of the foods logged most recently, newest first. */
export function useRecentFoodIds(limit = 8): string[] {
  const { data } = useLiveQuery(
    db
      .select({
        foodId: schema.foodEntries.foodId,
        last: sql<number>`max(${schema.foodEntries.createdAt})`,
      })
      .from(schema.foodEntries)
      .where(and(isNotNull(schema.foodEntries.foodId), isNull(schema.foodEntries.deletedAt)))
      .groupBy(schema.foodEntries.foodId)
      .orderBy(desc(sql`max(${schema.foodEntries.createdAt})`))
      .limit(limit),
  );
  return useMemo(() => (data ?? []).flatMap((r) => (r.foodId ? [r.foodId] : [])), [data]);
}

/** False from the moment `day` changes until its own rows arrive: the query shows the old ones. */
function useFresh(day: DayKey, updatedAt: Date | undefined): boolean {
  const [asked, setAsked] = useState({ day, staleAt: updatedAt });
  if (asked.day !== day) setAsked({ day, staleAt: updatedAt });
  return asked.day === day && updatedAt !== asked.staleAt;
}

export type EntryRow = typeof schema.foodEntries.$inferSelect & {
  foodName: string | null;
  servingLabel: string | null;
};

/** A day's live food entries with their food and serving names, oldest first. */
export function useDayEntries(day: DayKey): {
  entries: EntryRow[];
  loaded: boolean;
  /** `entries` really are `day`'s: after `day` changes, the query shows the old rows for a moment */
  fresh: boolean;
} {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({
        entry: schema.foodEntries,
        foodName: schema.foods.name,
        servingLabel: schema.foodServings.label,
        servingGrams: schema.foodServings.grams,
      })
      .from(schema.foodEntries)
      .leftJoin(schema.foods, eq(schema.foodEntries.foodId, schema.foods.id))
      .leftJoin(schema.foodServings, eq(schema.foodEntries.servingId, schema.foodServings.id))
      .where(and(eq(schema.foodEntries.day, day), isNull(schema.foodEntries.deletedAt)))
      .orderBy(asc(schema.foodEntries.createdAt)),
    [day],
  );
  const entries = useMemo(
    () =>
      (data ?? []).map((r) => ({
        ...r.entry,
        foodName: r.foodName,
        // a serving edited since this was logged no longer describes it: show the stored grams
        servingLabel:
          r.servingGrams != null &&
          r.entry.grams != null &&
          Math.abs(r.servingGrams * r.entry.quantity - r.entry.grams) <= 0.1
            ? r.servingLabel
            : null,
      })),
    [data],
  );
  return { entries, loaded: updatedAt !== undefined, fresh: useFresh(day, updatedAt) };
}

/** Millilitres drunk on a day; `loaded` and `fresh` as for its entries. */
export function useDayWater(day: DayKey): { ml: number; loaded: boolean; fresh: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ ml: sql<number>`coalesce(sum(${schema.waterEntries.ml}), 0)` })
      .from(schema.waterEntries)
      .where(and(eq(schema.waterEntries.day, day), isNull(schema.waterEntries.deletedAt))),
    [day],
  );
  return {
    ml: data?.[0]?.ml ?? 0,
    loaded: updatedAt !== undefined,
    fresh: useFresh(day, updatedAt),
  };
}

/**
 * The goals that applied on any day: that day's snapshot (or the nearest earlier one), else the
 * profile's current goals. Past "goal hit" never moves when the goal changes (spec §12).
 */
export function useGoalsOn(): {
  goalsOn: (day: DayKey) => { proteinGoalG: number; waterGoalMl: number };
  loaded: boolean;
} {
  const snaps = useLiveQuery(db.select().from(schema.dailyTargets));
  const profile = useLiveQuery(db.select().from(schema.profile));
  const goalsOn = useMemo(() => {
    const fallback = targetsFromProfile(profile.data?.[0]);
    const list = snaps.data ?? [];
    return (day: DayKey) => targetsOn(list, day) ?? fallback;
  }, [snaps.data, profile.data]);
  return { goalsOn, loaded: snaps.updatedAt !== undefined && profile.updatedAt !== undefined };
}

/** Protein per day between two days (inclusive), only days with entries. */
export function useProteinByDay(from: DayKey, to: DayKey) {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({
        day: schema.foodEntries.day,
        proteinG: sql<number>`sum(${schema.foodEntries.proteinG})`,
      })
      .from(schema.foodEntries)
      .where(
        and(
          gte(schema.foodEntries.day, from),
          lte(schema.foodEntries.day, to),
          isNull(schema.foodEntries.deletedAt),
        ),
      )
      .groupBy(schema.foodEntries.day),
    [from, to],
  );
  return { totals: data ?? [], loaded: updatedAt !== undefined };
}

/** Protein per food between two days; quick adds come back with a null food. */
export function useProteinByFood(from: DayKey, to: DayKey) {
  const { data } = useLiveQuery(
    db
      .select({
        foodId: schema.foodEntries.foodId,
        name: schema.foods.name,
        proteinG: sql<number>`sum(${schema.foodEntries.proteinG})`,
      })
      .from(schema.foodEntries)
      .leftJoin(schema.foods, eq(schema.foodEntries.foodId, schema.foods.id))
      .where(
        and(
          gte(schema.foodEntries.day, from),
          lte(schema.foodEntries.day, to),
          isNull(schema.foodEntries.deletedAt),
        ),
      )
      .groupBy(schema.foodEntries.foodId),
    [from, to],
  );
  return data ?? [];
}

export type SavedMeal = { id: string; name: string; items: number };

export function useSavedMeals(): SavedMeal[] {
  const { data } = useLiveQuery(
    db
      .select({
        id: schema.mealsSaved.id,
        name: schema.mealsSaved.name,
        items: sql<number>`count(${schema.mealSavedItems.id})`,
      })
      .from(schema.mealsSaved)
      .leftJoin(schema.mealSavedItems, eq(schema.mealSavedItems.mealId, schema.mealsSaved.id))
      .where(isNull(schema.mealsSaved.deletedAt))
      .groupBy(schema.mealsSaved.id)
      .orderBy(asc(schema.mealsSaved.name)),
  );
  return data ?? [];
}

export const logFood = (e: Parameters<typeof ops.logFood>[1]) => ops.logFood(db, e);
/** The Fuel quick tiles: 2 eggs, 1 scoop of whey. */
export const logQuickFood = (kind: 'eggs' | 'whey', day: DayKey, mealSlot: MealSlot) =>
  kind === 'eggs'
    ? ops.logFood(db, {
        day,
        mealSlot,
        foodId: SEED_FOOD.egg,
        servingId: SEED_SERVING.egg,
        quantity: 2,
      })
    : ops.logFood(db, {
        day,
        mealSlot,
        foodId: SEED_FOOD.whey,
        servingId: SEED_SERVING.whey,
        quantity: 1,
      });
export const logQuickProtein = (e: Parameters<typeof ops.logQuickProtein>[1]) =>
  ops.logQuickProtein(db, e);
export const setEntryDeleted = (ids: string[], deleted: boolean) =>
  ops.setEntryDeleted(db, ids, deleted);
export const addWater = (day: DayKey, ml: number) => ops.addWater(db, day, ml);
export const setWaterDeleted = (id: string, deleted: boolean) =>
  ops.setWaterDeleted(db, id, deleted);
export const undoLastWater = (day: DayKey) => ops.undoLastWater(db, day);
export const saveCustomFood = (input: FoodInput, id?: string) => ops.saveCustomFood(db, input, id);
export const removeCustomFood = (id: string) => ops.removeCustomFood(db, id);
export const setFavorite = (id: string, fav: boolean) => ops.setFavorite(db, id, fav);
export const saveMealFromEntries = (name: string, entryIds: string[]) =>
  ops.saveMealFromEntries(db, name, entryIds);
export const setMealDeleted = (id: string, deleted: boolean) => ops.setMealDeleted(db, id, deleted);
export const logSavedMeal = (mealId: string, day: DayKey, slot: MealSlot) =>
  ops.logSavedMeal(db, mealId, day, slot);
