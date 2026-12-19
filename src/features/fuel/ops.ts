/**
 * Fuel writes against any synchronous Drizzle db: expo-sqlite in the app (bound in repo.ts),
 * better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import {
  entryInRange,
  type FoodInput,
  GRAM_SERVING_LABEL,
  type MealSlot,
  nutrientsFor,
} from '@/domain/fuel';
import type { DayKey } from '@/utils/dates';
import { newId } from '@/utils/ids';

type SyncDb = SeedDb;

/** Logs `quantity` of a serving of a food; nutrients are computed now and stored on the entry. */
export function logFood(
  d: SyncDb,
  e: { day: DayKey; mealSlot: MealSlot; foodId: string; servingId: string; quantity: number },
): string {
  const food = d.select().from(schema.foods).where(eq(schema.foods.id, e.foodId)).get();
  const serving = d
    .select()
    .from(schema.foodServings)
    .where(and(eq(schema.foodServings.id, e.servingId), eq(schema.foodServings.foodId, e.foodId)))
    .get();
  if (!food || !serving) throw new Error('unknown food or serving');
  const grams = Math.round(serving.grams * e.quantity * 10) / 10;
  if (!entryInRange(e.quantity, grams)) throw new Error('quantity out of range');
  const id = newId();
  d.insert(schema.foodEntries)
    .values({ id, ...e, grams, ...nutrientsFor(food, grams) })
    .run();
  return id;
}

/** "Quick protein": grams with no food (eating out). */
export function logQuickProtein(
  d: SyncDb,
  e: { day: DayKey; mealSlot: MealSlot; proteinG: number; label: string | null },
): string {
  if (!(e.proteinG > 0)) throw new Error('protein must be positive');
  const id = newId();
  d.insert(schema.foodEntries)
    .values({
      id,
      day: e.day,
      mealSlot: e.mealSlot,
      proteinG: Math.round(e.proteinG * 10) / 10,
      quickLabel: e.label?.trim() || null,
    })
    .run();
  return id;
}

/** Soft delete (Undo puts it back). */
export function setEntryDeleted(d: SyncDb, ids: string[], deleted: boolean) {
  if (!ids.length) return;
  d.update(schema.foodEntries)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(inArray(schema.foodEntries.id, ids))
    .run();
}

export function addWater(d: SyncDb, day: DayKey, ml: number, at = Date.now()): string {
  if (!(ml > 0)) throw new Error('ml must be positive');
  const id = newId();
  d.insert(schema.waterEntries)
    .values({ id, day, ml: Math.round(ml), at })
    .run();
  return id;
}

export function setWaterDeleted(d: SyncDb, id: string, deleted: boolean) {
  d.update(schema.waterEntries)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(eq(schema.waterEntries.id, id))
    .run();
}

/** Removes the day's latest glass; returns its id (for a redo) or null if there was none. */
export function undoLastWater(d: SyncDb, day: DayKey): string | null {
  const last = d
    .select()
    .from(schema.waterEntries)
    .where(and(eq(schema.waterEntries.day, day), isNull(schema.waterEntries.deletedAt)))
    .orderBy(desc(schema.waterEntries.at), desc(schema.waterEntries.createdAt))
    .get();
  if (!last) return null;
  setWaterDeleted(d, last.id, true);
  return last.id;
}

/**
 * Creates (no id) or edits a custom food. Every food has a "100 g" serving; the optional own
 * serving becomes the default. Logged entries keep their stored nutrients, so editing is safe.
 */
export function saveCustomFood(d: SyncDb, input: FoodInput, id?: string): string {
  return d.transaction((tx) => {
    const values = {
      name: input.name.trim(),
      proteinPer100g: input.proteinPer100g,
      kcalPer100g: input.kcalPer100g,
      carbsPer100g: input.carbsPer100g,
      fatPer100g: input.fatPer100g,
    };
    const foodId = id ?? newId();
    if (id) {
      const existing = tx.select().from(schema.foods).where(eq(schema.foods.id, id)).get();
      if (!existing?.isCustom) throw new Error('only custom foods can be edited');
      tx.update(schema.foods).set(values).where(eq(schema.foods.id, id)).run();
    } else {
      tx.insert(schema.foods)
        .values({ id: foodId, ...values, isCustom: true })
        .run();
    }

    const servings = tx
      .select()
      .from(schema.foodServings)
      .where(eq(schema.foodServings.foodId, foodId))
      .all();
    let gramId = servings.find((s) => s.label === GRAM_SERVING_LABEL)?.id;
    if (!gramId) {
      gramId = newId();
      tx.insert(schema.foodServings)
        .values({ id: gramId, foodId, label: GRAM_SERVING_LABEL, grams: 100 })
        .run();
    }
    const own = servings.find((s) => s.id !== gramId);
    let defaultId = gramId;
    if (input.serving) {
      if (own) {
        tx.update(schema.foodServings)
          .set(input.serving)
          .where(eq(schema.foodServings.id, own.id))
          .run();
        defaultId = own.id;
      } else {
        defaultId = newId();
        tx.insert(schema.foodServings)
          .values({ id: defaultId, foodId, ...input.serving })
          .run();
      }
    } else if (own) {
      // saved meals move to the gram serving with the same weight; entries keep their stored grams
      tx.update(schema.mealSavedItems)
        .set({
          servingId: gramId,
          quantity: sql`${schema.mealSavedItems.quantity} * ${own.grams} / 100.0`,
        })
        .where(eq(schema.mealSavedItems.servingId, own.id))
        .run();
      tx.delete(schema.foodServings).where(eq(schema.foodServings.id, own.id)).run();
    }
    tx.update(schema.foods)
      .set({ defaultServingId: defaultId })
      .where(eq(schema.foods.id, foodId))
      .run();
    return foodId;
  });
}

/** A custom food used in history or a saved meal is archived (spec §12); an unused one is deleted. */
export function removeCustomFood(d: SyncDb, id: string): 'archived' | 'deleted' {
  return d.transaction((tx) => {
    const food = tx.select().from(schema.foods).where(eq(schema.foods.id, id)).get();
    if (!food?.isCustom) throw new Error('only custom foods can be removed');
    const used =
      tx
        .select({ id: schema.foodEntries.id })
        .from(schema.foodEntries)
        .where(eq(schema.foodEntries.foodId, id))
        .get() ??
      tx
        .select({ id: schema.mealSavedItems.id })
        .from(schema.mealSavedItems)
        .where(eq(schema.mealSavedItems.foodId, id))
        .get();
    if (used) {
      tx.update(schema.foods).set({ archived: true }).where(eq(schema.foods.id, id)).run();
      return 'archived';
    }
    tx.delete(schema.foods).where(eq(schema.foods.id, id)).run();
    return 'deleted';
  });
}

export function setFavorite(d: SyncDb, id: string, isFavorite: boolean) {
  d.update(schema.foods).set({ isFavorite }).where(eq(schema.foods.id, id)).run();
}

/** Saves the food entries (quick adds have no food, so they are left out) as a named meal. */
export function saveMealFromEntries(d: SyncDb, name: string, entryIds: string[]): string | null {
  return d.transaction((tx) => {
    const entries = entryIds.length
      ? tx
          .select()
          .from(schema.foodEntries)
          .where(inArray(schema.foodEntries.id, entryIds))
          .all()
          .filter((e) => e.foodId && !e.deletedAt)
      : [];
    if (!entries.length || !name.trim()) return null;
    const mealId = newId();
    tx.insert(schema.mealsSaved).values({ id: mealId, name: name.trim() }).run();
    tx.insert(schema.mealSavedItems)
      .values(
        entries.map((e) => ({
          mealId,
          foodId: e.foodId as string,
          servingId: e.servingId,
          // no serving left (deleted custom serving): remember grams as a quantity of "100 g"
          quantity: e.servingId ? e.quantity : (e.grams ?? 0) / 100,
        })),
      )
      .run();
    return mealId;
  });
}

export function setMealDeleted(d: SyncDb, id: string, deleted: boolean) {
  d.update(schema.mealsSaved)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(eq(schema.mealsSaved.id, id))
    .run();
}

/** Logs every item of a saved meal into one slot; returns the new entry ids (for Undo). */
export function logSavedMeal(d: SyncDb, mealId: string, day: DayKey, mealSlot: MealSlot): string[] {
  return d.transaction((tx) => {
    const items = tx
      .select({ item: schema.mealSavedItems, food: schema.foods })
      .from(schema.mealSavedItems)
      .innerJoin(schema.foods, eq(schema.mealSavedItems.foodId, schema.foods.id))
      .where(eq(schema.mealSavedItems.mealId, mealId))
      .all();
    const ids: string[] = [];
    for (const { item, food } of items) {
      const servingId =
        item.servingId ??
        tx
          .select({ id: schema.foodServings.id })
          .from(schema.foodServings)
          .where(
            and(
              eq(schema.foodServings.foodId, food.id),
              eq(schema.foodServings.label, GRAM_SERVING_LABEL),
            ),
          )
          .get()?.id;
      if (!servingId || !(item.quantity > 0)) continue;
      ids.push(logFood(tx, { day, mealSlot, foodId: food.id, servingId, quantity: item.quantity }));
    }
    return ids;
  });
}
