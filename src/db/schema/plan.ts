import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { problems } from './code';
import { archived, day, deletedAt, id, sortOrder, timestamps } from './columns';

export type HabitSchedule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] } // ISO 1 = Monday … 7 = Sunday
  | { kind: 'times_per_week'; times: number };

export const habits = sqliteTable('habits', {
  id: id(),
  name: text('name').notNull(),
  icon: text('icon'),
  tone: text('tone'),
  type: text('type', { enum: ['yes_no', 'count', 'duration'] }).notNull(),
  targetCount: integer('target_count'),
  schedule: text('schedule', { mode: 'json' })
    .$type<HabitSchedule>()
    .notNull()
    .default({ kind: 'daily' }),
  /** Local `HH:mm`, null = no reminder. */
  reminderTime: text('reminder_time'),
  isHabitOfWeek: integer('is_habit_of_week', { mode: 'boolean' }).notNull().default(false),
  archived: archived(),
  sortOrder: sortOrder(),
  ...timestamps,
});

/** One row per habit per day; un-ticking deletes the row (the toggle is its own undo). */
export const habitLogs = sqliteTable(
  'habit_logs',
  {
    id: id(),
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    day: day(),
    value: integer('value').notNull().default(1),
    isFreeze: integer('is_freeze', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('habit_logs_habit_day_uq').on(t.habitId, t.day),
    index('habit_logs_day_idx').on(t.day),
  ],
);

export const categories = sqliteTable('categories', {
  id: id(),
  name: text('name').notNull(),
  tone: text('tone'),
  sortOrder: sortOrder(),
  archived: archived(),
  ...timestamps,
});

export const tasks = sqliteTable(
  'tasks',
  {
    id: id(),
    title: text('title').notNull(),
    notes: text('notes'),
    categoryId: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
    dueDay: text('due_day'),
    /** Local `HH:mm` */
    dueTime: text('due_time'),
    priority: text('priority', { enum: ['low', 'med', 'high'] })
      .notNull()
      .default('med'),
    isDeadline: integer('is_deadline', { mode: 'boolean' }).notNull().default(false),
    link: text('link'),
    completedAt: integer('completed_at'),
    sortOrder: sortOrder(),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [index('tasks_category_idx').on(t.categoryId), index('tasks_due_day_idx').on(t.dueDay)],
);

export const subtasks = sqliteTable(
  'subtasks',
  {
    id: id(),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    done: integer('done', { mode: 'boolean' }).notNull().default(false),
    sortOrder: sortOrder(),
    ...timestamps,
  },
  (t) => [index('subtasks_task_idx').on(t.taskId)],
);

export const focusSessions = sqliteTable(
  'focus_sessions',
  {
    id: id(),
    /** Day the session started; added vs spec so daily/weekly focus minutes are an indexed lookup. */
    day: day(),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    minutes: integer('minutes').notNull().default(0),
    taskId: text('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    problemId: text('problem_id').references(() => problems.id, { onDelete: 'set null' }),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [
    index('focus_sessions_day_idx').on(t.day),
    index('focus_sessions_task_idx').on(t.taskId),
    index('focus_sessions_problem_idx').on(t.problemId),
  ],
);
