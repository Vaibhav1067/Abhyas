import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { foodServingSeeds, foodSeeds, SEED_FOOD } from '@/db/seed/foods';
import { runSeeds } from '@/db/seed/runner';
import { matchFoodQuery } from '@/domain/fuel';
import { replaceAllData, exportTables } from '@/features/settings/ops';

import {
  addWater,
  logFood,
  logQuickProtein,
  logSavedMeal,
  removeCustomFood,
  saveCustomFood,
  saveMealFromEntries,
  setEntryDeleted,
  setFavorite,
  undoLastWater,
} from './ops';

function freshDb() {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  sqlite.pragma('foreign_keys = ON');
  runSeeds(db);
  return db;
}
type Db = ReturnType<typeof freshDb>;

const DAY = '2026-12-19';
const entries = (db: Db) => db.select().from(schema.foodEntries).all();
const servingOf = (db: Db, foodId: string, label: string) =>
  db
    .select()
    .from(schema.foodServings)
    .where(eq(schema.foodServings.foodId, foodId))
    .all()
    .find((s) => s.label === label)!;

describe('food seed', () => {
  it('inserts every food and serving once, and survives a re-run without seed_meta', () => {
    const db = freshDb();
    db.delete(schema.seedMeta).run();
    runSeeds(db);
    expect(db.select().from(schema.foods).all()).toHaveLength(foodSeeds.length);
    expect(db.select().from(schema.foodServings).all()).toHaveLength(foodServingSeeds.length);
  });

  it('comes back after a reset and is not duplicated by restoring a backup', () => {
    const db = freshDb();
    const backup = exportTables(db);
    replaceAllData(db, backup);
    expect(db.select().from(schema.foods).all()).toHaveLength(foodSeeds.length);
    replaceAllData(db, {});
    expect(db.select().from(schema.foods).all()).toHaveLength(foodSeeds.length);
  });

  it('every default serving belongs to its own food', () => {
    const db = freshDb();
    for (const f of db.select().from(schema.foods).all()) {
      const s = db
        .select()
        .from(schema.foodServings)
        .where(eq(schema.foodServings.id, f.defaultServingId!))
        .get();
      expect(s?.foodId).toBe(f.id);
    }
  });

  it('parses the spec’s examples against the real seed', () => {
    const db = freshDb();
    const foods = db
      .select()
      .from(schema.foods)
      .all()
      .map((f) => ({
        ...f,
        servings: db
          .select()
          .from(schema.foodServings)
          .where(eq(schema.foodServings.foodId, f.id))
          .all(),
      }));
    const m = (t: string) => {
      const r = matchFoodQuery(foods, t);
      return r && [r.food.name, r.serving.label, r.quantity];
    };
    expect(m('2 eggs')).toEqual(['Egg', '1 egg', 2]);
    expect(m('150 g paneer')).toEqual(['Paneer', '100 g', 1.5]);
    expect(m('150g paneer')).toEqual(['Paneer', '100 g', 1.5]);
    expect(m('1.5 scoop whey')).toEqual(['Whey protein', '1 scoop', 1.5]);
    expect(m('200ml milk')).toEqual(['Milk, toned', '100 ml', 2]);
    expect(m('3 rotis')).toEqual(['Roti', '1 roti', 3]);
    expect(m('2 idlis')).toEqual(['Idli', '1 idli', 2]);
    expect(m('1 katori dal')?.[0]).toMatch(/dal/);
    expect(m('2 egg whites')).toEqual(['Egg white', '1 egg white', 2]);
    expect(m('2 slices cheese')).toEqual(['Cheese slice', '1 slice', 2]);
    expect(m('1 bowl chole')).toEqual(['Chole', '1 katori', 1]);
    expect(m('2 pizzas')).toBeNull();
  });
});

describe('logging food', () => {
  it('stores grams and nutrients computed at log time', () => {
    const db = freshDb();
    const egg = servingOf(db, SEED_FOOD.egg, '1 egg');
    logFood(db, {
      day: DAY,
      mealSlot: 'breakfast',
      foodId: SEED_FOOD.egg,
      servingId: egg.id,
      quantity: 2,
    });
    expect(entries(db)[0]).toMatchObject({
      day: DAY,
      mealSlot: 'breakfast',
      quantity: 2,
      grams: 100,
      proteinG: 12.6,
      kcal: 155,
      quickLabel: null,
    });
  });

  it('editing a food later never rewrites a logged entry', () => {
    const db = freshDb();
    const id = saveCustomFood(db, {
      name: 'Sattu',
      proteinPer100g: 20,
      kcalPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      serving: { label: '1 glass', grams: 50 },
    });
    const food = db.select().from(schema.foods).where(eq(schema.foods.id, id)).get()!;
    logFood(db, {
      day: DAY,
      mealSlot: 'snacks',
      foodId: id,
      servingId: food.defaultServingId!,
      quantity: 1,
    });
    saveCustomFood(
      db,
      {
        name: 'Sattu',
        proteinPer100g: 25,
        kcalPer100g: 400,
        carbsPer100g: null,
        fatPer100g: null,
        serving: null,
      },
      id,
    );
    expect(entries(db)[0]).toMatchObject({ grams: 50, proteinG: 10, kcal: null });
    // the dropped serving is gone; the entry keeps its grams
    expect(entries(db)[0].servingId).toBeNull();
  });

  it('a saved meal using a dropped serving moves to grams with the same weight', () => {
    const db = freshDb();
    const id = saveCustomFood(db, {
      name: 'Sattu',
      proteinPer100g: 20,
      kcalPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      serving: { label: '1 glass', grams: 50 },
    });
    const food = db.select().from(schema.foods).where(eq(schema.foods.id, id)).get()!;
    const entry = logFood(db, {
      day: DAY,
      mealSlot: 'snacks',
      foodId: id,
      servingId: food.defaultServingId!,
      quantity: 2,
    });
    const meal = saveMealFromEntries(db, 'Sattu x2', [entry])!;
    saveCustomFood(db, { ...food, name: 'Sattu', serving: null }, id);
    expect(db.select().from(schema.mealSavedItems).get()).toMatchObject({
      servingId: servingOf(db, id, '100 g').id,
      quantity: 1,
    });
    logSavedMeal(db, meal, '2026-12-20', 'lunch');
    expect(entries(db).find((e) => e.day === '2026-12-20')).toMatchObject({
      grams: 100,
      proteinG: 20,
    });
  });

  it('rejects a serving of another food and non-positive amounts', () => {
    const db = freshDb();
    const whey = servingOf(db, SEED_FOOD.whey, '1 scoop');
    expect(() =>
      logFood(db, {
        day: DAY,
        mealSlot: 'lunch',
        foodId: SEED_FOOD.egg,
        servingId: whey.id,
        quantity: 1,
      }),
    ).toThrow();
    expect(() =>
      logFood(db, {
        day: DAY,
        mealSlot: 'lunch',
        foodId: SEED_FOOD.whey,
        servingId: whey.id,
        quantity: 0,
      }),
    ).toThrow();
    for (const quantity of [-1, 21, 99999, Infinity, NaN]) {
      expect(() =>
        logFood(db, {
          day: DAY,
          mealSlot: 'lunch',
          foodId: SEED_FOOD.whey,
          servingId: whey.id,
          quantity,
        }),
      ).toThrow();
    }
    expect(() =>
      logQuickProtein(db, { day: DAY, mealSlot: 'lunch', proteinG: 0, label: null }),
    ).toThrow();
    expect(entries(db)).toHaveLength(0);
  });

  it('quick protein has no food, trims its label, and undo restores a deleted entry', () => {
    const db = freshDb();
    const id = logQuickProtein(db, {
      day: DAY,
      mealSlot: 'dinner',
      proteinG: 20,
      label: '  thali ',
    });
    expect(entries(db)[0]).toMatchObject({ foodId: null, proteinG: 20, quickLabel: 'thali' });
    setEntryDeleted(db, [id], true);
    expect(entries(db)[0].deletedAt).toEqual(expect.any(Number));
    setEntryDeleted(db, [id], false);
    expect(entries(db)[0].deletedAt).toBeNull();
    logQuickProtein(db, { day: DAY, mealSlot: 'dinner', proteinG: 5, label: '   ' });
    expect(entries(db)[1].quickLabel).toBeNull();
  });
});

describe('water', () => {
  it('undo removes the latest glass of that day only', () => {
    const db = freshDb();
    addWater(db, DAY, 250, 1000);
    const big = addWater(db, DAY, 500, 2000);
    addWater(db, '2026-12-18', 300, 3000);
    expect(undoLastWater(db, DAY)).toBe(big);
    const live = db
      .select()
      .from(schema.waterEntries)
      .all()
      .filter((w) => !w.deletedAt)
      .map((w) => [w.day, w.ml]);
    expect(live).toEqual([
      [DAY, 250],
      ['2026-12-18', 300],
    ]);
    undoLastWater(db, DAY);
    expect(undoLastWater(db, DAY)).toBeNull();
  });
});

describe('custom foods', () => {
  const sattu = {
    name: ' Sattu ',
    proteinPer100g: 20,
    kcalPer100g: 400,
    carbsPer100g: null,
    fatPer100g: null,
    serving: null,
  };

  it('always has a 100 g serving; its own serving becomes the default', () => {
    const db = freshDb();
    const id = saveCustomFood(db, sattu);
    let food = db.select().from(schema.foods).where(eq(schema.foods.id, id)).get()!;
    expect(food).toMatchObject({ name: 'Sattu', isCustom: true });
    expect(food.defaultServingId).toBe(servingOf(db, id, '100 g').id);
    saveCustomFood(db, { ...sattu, serving: { label: '1 glass', grams: 40 } }, id);
    food = db.select().from(schema.foods).where(eq(schema.foods.id, id)).get()!;
    expect(food.defaultServingId).toBe(servingOf(db, id, '1 glass').id);
    saveCustomFood(db, { ...sattu, serving: { label: '1 mug', grams: 60 } }, id);
    expect(
      db.select().from(schema.foodServings).where(eq(schema.foodServings.foodId, id)).all(),
    ).toHaveLength(2);
  });

  it('seed foods cannot be edited or removed', () => {
    const db = freshDb();
    expect(() => saveCustomFood(db, sattu, SEED_FOOD.egg)).toThrow();
    expect(() => removeCustomFood(db, SEED_FOOD.egg)).toThrow();
  });

  it('deletes an unused food, archives one used in history or a saved meal', () => {
    const db = freshDb();
    const unused = saveCustomFood(db, sattu);
    expect(removeCustomFood(db, unused)).toBe('deleted');
    expect(
      db.select().from(schema.foodServings).where(eq(schema.foodServings.foodId, unused)).all(),
    ).toEqual([]);

    const used = saveCustomFood(db, sattu);
    const s = servingOf(db, used, '100 g');
    const entry = logFood(db, {
      day: DAY,
      mealSlot: 'lunch',
      foodId: used,
      servingId: s.id,
      quantity: 1,
    });
    setEntryDeleted(db, [entry], true); // even a deleted entry may be undone, so keep the food
    expect(removeCustomFood(db, used)).toBe('archived');
    expect(entries(db)[0].foodId).toBe(used);
  });

  it('favourites toggle', () => {
    const db = freshDb();
    setFavorite(db, SEED_FOOD.whey, true);
    expect(
      db.select().from(schema.foods).where(eq(schema.foods.id, SEED_FOOD.whey)).get()?.isFavorite,
    ).toBe(true);
  });
});

describe('saved meals', () => {
  it('saves food entries (not quick adds) and logs the whole meal in one go', () => {
    const db = freshDb();
    const scoop = servingOf(db, SEED_FOOD.whey, '1 scoop');
    const milk = servingOf(db, 'seed-food-milk-toned', '1 glass');
    const a = logFood(db, {
      day: DAY,
      mealSlot: 'post_workout',
      foodId: SEED_FOOD.whey,
      servingId: scoop.id,
      quantity: 1,
    });
    const b = logFood(db, {
      day: DAY,
      mealSlot: 'post_workout',
      foodId: 'seed-food-milk-toned',
      servingId: milk.id,
      quantity: 1,
    });
    const q = logQuickProtein(db, { day: DAY, mealSlot: 'post_workout', proteinG: 5, label: null });
    const meal = saveMealFromEntries(db, ' Shake ', [a, b, q])!;
    expect(db.select().from(schema.mealSavedItems).all()).toHaveLength(2);

    const ids = logSavedMeal(db, meal, '2026-12-20', 'breakfast');
    expect(ids).toHaveLength(2);
    const logged = entries(db).filter((e) => e.day === '2026-12-20');
    expect(logged.map((e) => e.mealSlot)).toEqual(['breakfast', 'breakfast']);
    expect(logged.reduce((s, e) => s + e.proteinG, 0)).toBeCloseTo(24 + 8);
  });

  it('refuses an empty meal or a meal of only quick adds', () => {
    const db = freshDb();
    const q = logQuickProtein(db, { day: DAY, mealSlot: 'lunch', proteinG: 5, label: null });
    expect(saveMealFromEntries(db, 'x', [q])).toBeNull();
    expect(saveMealFromEntries(db, 'x', [])).toBeNull();
    expect(db.select().from(schema.mealsSaved).all()).toEqual([]);
  });
});
