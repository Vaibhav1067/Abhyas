import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { day, deletedAt, id, timestamps } from './columns';

/** Free-form app settings (theme, units, notification prefs…). */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
  ...timestamps,
});

/** Single row (id is always 1): the user's current profile and goals. */
export const profile = sqliteTable(
  'profile',
  {
    id: integer('id').primaryKey().default(1),
    name: text('name'),
    bodyWeightKg: real('body_weight_kg'),
    proteinGoalG: integer('protein_goal_g'),
    waterGoalMl: integer('water_goal_ml'),
    dsaTarget: integer('dsa_target'),
    dsaTargetDate: text('dsa_target_date'),
    dsaLanguage: text('dsa_language'),
    trainingDaysPerWeek: integer('training_days_per_week'),
    split: text('split'),
    /** ISO weekday the week starts on; the app uses 1 (Monday). */
    weekStart: integer('week_start').notNull().default(1),
    ...timestamps,
  },
  (t) => [check('profile_single_row', sql`${t.id} = 1`)],
);

/**
 * Goals snapshotted per day (CLAUDE.md delta), so changing a goal never rewrites past "goal hit" history.
 * Written on first open of a day and whenever a goal changes today.
 */
export const dailyTargets = sqliteTable('daily_targets', {
  day: text('day').primaryKey(),
  proteinGoalG: integer('protein_goal_g').notNull(),
  waterGoalMl: integer('water_goal_ml').notNull(),
  dsaTarget: integer('dsa_target').notNull(),
  ...timestamps,
});

export const bodyWeightLog = sqliteTable(
  'body_weight_log',
  {
    id: id(),
    day: day(),
    weightKg: real('weight_kg').notNull(),
    note: text('note'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [index('body_weight_log_day_idx').on(t.day)],
);

export const bodyMeasurements = sqliteTable(
  'body_measurements',
  {
    id: id(),
    day: day(),
    waistCm: real('waist_cm'),
    chestCm: real('chest_cm'),
    armCm: real('arm_cm'),
    thighCm: real('thigh_cm'),
    hipCm: real('hip_cm'),
    neckCm: real('neck_cm'),
    note: text('note'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [index('body_measurements_day_idx').on(t.day)],
);

/** Single row (id is always 1): the version of bundled seed data already applied. */
export const seedMeta = sqliteTable(
  'seed_meta',
  {
    id: integer('id').primaryKey().default(1),
    version: integer('version').notNull().default(0),
    ...timestamps,
  },
  (t) => [check('seed_meta_single_row', sql`${t.id} = 1`)],
);
