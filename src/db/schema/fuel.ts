import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

import { archived, day, deletedAt, id, timestamps } from './columns';

export const foods = sqliteTable(
  'foods',
  {
    id: id(),
    name: text('name').notNull(),
    proteinPer100g: real('protein_per_100g').notNull(),
    kcalPer100g: real('kcal_per_100g'),
    carbsPer100g: real('carbs_per_100g'),
    fatPer100g: real('fat_per_100g'),
    defaultServingId: text('default_serving_id').references(
      (): AnySQLiteColumn => foodServings.id,
      {
        onDelete: 'set null',
      },
    ),
    /** Where the numbers come from (IFCT, label, USDA…); seed validation requires it. */
    source: text('source'),
    isApprox: integer('is_approx', { mode: 'boolean' }).notNull().default(false),
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
    isFavorite: integer('is_favorite', { mode: 'boolean' }).notNull().default(false),
    archived: archived(),
    ...timestamps,
  },
  (t) => [index('foods_default_serving_idx').on(t.defaultServingId)],
);

export const foodServings = sqliteTable(
  'food_servings',
  {
    id: id(),
    foodId: text('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
    /** e.g. "1 egg", "1 scoop" */
    label: text('label').notNull(),
    grams: real('grams').notNull(),
    ...timestamps,
  },
  (t) => [index('food_servings_food_idx').on(t.foodId)],
);

export const mealsSaved = sqliteTable('meals_saved', {
  id: id(),
  name: text('name').notNull(),
  ...timestamps,
  deletedAt: deletedAt(),
});

export const mealSavedItems = sqliteTable(
  'meal_saved_items',
  {
    id: id(),
    mealId: text('meal_id')
      .notNull()
      .references(() => mealsSaved.id, { onDelete: 'cascade' }),
    foodId: text('food_id')
      .notNull()
      .references(() => foods.id),
    servingId: text('serving_id').references(() => foodServings.id, { onDelete: 'set null' }),
    quantity: real('quantity').notNull().default(1),
    ...timestamps,
  },
  (t) => [
    index('meal_saved_items_meal_idx').on(t.mealId),
    index('meal_saved_items_food_idx').on(t.foodId),
    index('meal_saved_items_serving_idx').on(t.servingId),
  ],
);

/**
 * Nutrients are computed at log time and stored on the entry, so editing or archiving a food
 * never rewrites history. food_id is null for quick adds ("+10 g", quick_label).
 */
export const foodEntries = sqliteTable(
  'food_entries',
  {
    id: id(),
    day: day(),
    mealSlot: text('meal_slot', {
      enum: ['breakfast', 'lunch', 'snacks', 'dinner', 'post_workout'],
    }).notNull(),
    foodId: text('food_id').references(() => foods.id, { onDelete: 'set null' }),
    servingId: text('serving_id').references(() => foodServings.id, { onDelete: 'set null' }),
    quantity: real('quantity').notNull().default(1),
    grams: real('grams'),
    proteinG: real('protein_g').notNull(),
    kcal: real('kcal'),
    carbsG: real('carbs_g'),
    fatG: real('fat_g'),
    quickLabel: text('quick_label'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [
    index('food_entries_day_idx').on(t.day),
    index('food_entries_food_idx').on(t.foodId),
    index('food_entries_serving_idx').on(t.servingId),
  ],
);

export const waterEntries = sqliteTable(
  'water_entries',
  {
    id: id(),
    day: day(),
    ml: integer('ml').notNull(),
    /** Instant of the sip, epoch ms. */
    at: integer('at').notNull(),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [index('water_entries_day_idx').on(t.day)],
);
