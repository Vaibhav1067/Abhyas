import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

import { archived, day, deletedAt, id, sortOrder, timestamps } from './columns';

export const exercises = sqliteTable('exercises', {
  id: id(),
  name: text('name').notNull(),
  primaryMuscle: text('primary_muscle').notNull(),
  secondaryMuscles: text('secondary_muscles', { mode: 'json' })
    .$type<string[]>()
    .notNull()
    .default([]),
  equipment: text('equipment'),
  /** e.g. weight_reps, bodyweight_reps, assisted, duration, distance */
  type: text('type').notNull(),
  notes: text('notes'),
  /** kg per stepper tap; null = the default for the equipment (2.5 kg, dumbbells 2 kg) */
  weightStep: real('weight_step'),
  isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
  archived: archived(),
  ...timestamps,
});

export const templates = sqliteTable('templates', {
  id: id(),
  name: text('name').notNull(),
  sortOrder: sortOrder(),
  archived: archived(),
  ...timestamps,
});

export const templateExercises = sqliteTable(
  'template_exercises',
  {
    id: id(),
    templateId: text('template_id')
      .notNull()
      .references(() => templates.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    sortOrder: sortOrder(),
    targetSets: integer('target_sets').notNull().default(3),
    repMin: integer('rep_min'),
    repMax: integer('rep_max'),
    restSec: integer('rest_sec'),
    /** Same number = same superset (CLAUDE.md delta, replaces exercise_groups). */
    supersetGroup: integer('superset_group'),
    /** e.g. "slow eccentric", "seat height 4"; shown on the exercise during the workout */
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('template_exercises_template_idx').on(t.templateId),
    index('template_exercises_exercise_idx').on(t.exerciseId),
  ],
);

export const programs = sqliteTable('programs', {
  id: id(),
  name: text('name').notNull(),
  mode: text('mode', { enum: ['fixed_weekdays', 'rotation'] }).notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
  deloadEveryWeeks: integer('deload_every_weeks'),
  startedDay: text('started_day'),
  archived: archived(),
  ...timestamps,
});

export const programDays = sqliteTable(
  'program_days',
  {
    id: id(),
    programId: text('program_id')
      .notNull()
      .references(() => programs.id, { onDelete: 'cascade' }),
    sortOrder: sortOrder(),
    /** 1 = Monday … 7 = Sunday in fixed_weekdays mode; null in rotation mode. */
    weekday: integer('weekday'),
    name: text('name').notNull(),
    /** Replaces spec's is_rest + kind pair: `kind = 'rest'` is the single source of truth. */
    kind: text('kind', { enum: ['workout', 'rest', 'active_recovery'] })
      .notNull()
      .default('workout'),
    templateId: text('template_id').references(() => templates.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    index('program_days_program_idx').on(t.programId),
    index('program_days_template_idx').on(t.templateId),
  ],
);

export const rotationState = sqliteTable('rotation_state', {
  programId: text('program_id')
    .primaryKey()
    .references(() => programs.id, { onDelete: 'cascade' }),
  currentDayOrder: integer('current_day_order').notNull().default(0),
  updatedDay: text('updated_day'),
  ...timestamps,
});

/** Plates available in the user's gym, for the plate calculator. */
export const gymPlates = sqliteTable('gym_plates', {
  kg: real('kg').primaryKey(),
  count: integer('count').notNull(),
  ...timestamps,
});

export const workouts = sqliteTable(
  'workouts',
  {
    id: id(),
    /** Day the workout STARTED (23:50 start stays on that day). */
    day: day(),
    programDayId: text('program_day_id').references((): AnySQLiteColumn => programDays.id, {
      onDelete: 'set null',
    }),
    templateId: text('template_id').references(() => templates.id, { onDelete: 'set null' }),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    notes: text('notes'),
    /** 1–5 */
    energy: integer('energy'),
    status: text('status', { enum: ['in_progress', 'done'] })
      .notNull()
      .default('in_progress'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [
    index('workouts_day_idx').on(t.day),
    index('workouts_program_day_idx').on(t.programDayId),
    index('workouts_template_idx').on(t.templateId),
  ],
);

export const workoutExercises = sqliteTable(
  'workout_exercises',
  {
    id: id(),
    workoutId: text('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    /** No cascade: exercises used in history are archived, never deleted. */
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    sortOrder: sortOrder(),
    note: text('note'),
    supersetGroup: integer('superset_group'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [
    index('workout_exercises_workout_idx').on(t.workoutId),
    index('workout_exercises_exercise_idx').on(t.exerciseId),
  ],
);

export const sets = sqliteTable(
  'sets',
  {
    id: id(),
    workoutExerciseId: text('workout_exercise_id')
      .notNull()
      .references(() => workoutExercises.id, { onDelete: 'cascade' }),
    sortOrder: sortOrder(),
    setType: text('set_type', { enum: ['normal', 'warmup', 'drop', 'failure'] })
      .notNull()
      .default('normal'),
    weightKg: real('weight_kg'),
    perSide: integer('per_side', { mode: 'boolean' }).notNull().default(false),
    addedOrAssistKg: real('added_or_assist_kg'),
    reps: integer('reps'),
    durationSec: integer('duration_sec'),
    distanceM: real('distance_m'),
    rpe: real('rpe'),
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    isPrWeight: integer('is_pr_weight', { mode: 'boolean' }).notNull().default(false),
    isPrE1rm: integer('is_pr_e1rm', { mode: 'boolean' }).notNull().default(false),
    isPrReps: integer('is_pr_reps', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [index('sets_workout_exercise_idx').on(t.workoutExerciseId)],
);

export const cardioLog = sqliteTable(
  'cardio_log',
  {
    id: id(),
    day: day(),
    type: text('type').notNull(),
    minutes: real('minutes').notNull(),
    distanceKm: real('distance_km'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [index('cardio_log_day_idx').on(t.day)],
);
