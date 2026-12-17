import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import { day, deletedAt, id, sortOrder, timestamps } from './columns';

export const problems = sqliteTable(
  'problems',
  {
    id: id(),
    lcNumber: integer('lc_number'),
    title: text('title').notNull(),
    /** LeetCode slug; unique so sync and the bundled list never create duplicates. Null for custom problems. */
    slug: text('slug'),
    difficulty: text('difficulty', { enum: ['easy', 'medium', 'hard'] }).notNull(),
    url: text('url'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('problems_slug_uq').on(t.slug),
    index('problems_lc_number_idx').on(t.lcNumber),
  ],
);

/** Many attempts per problem; "solved" = distinct problems with a solved_* status (CLAUDE.md delta). */
export const problemLogs = sqliteTable(
  'problem_logs',
  {
    id: id(),
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id),
    day: day(),
    status: text('status', {
      enum: ['solved_alone', 'solved_hint', 'saw_solution', 'attempted'],
    }).notNull(),
    language: text('language'),
    timeMin: integer('time_min'),
    /** 1–5 */
    confidence: integer('confidence'),
    pattern: text('pattern'),
    notesMd: text('notes_md'),
    ...timestamps,
    deletedAt: deletedAt(),
  },
  (t) => [
    index('problem_logs_problem_idx').on(t.problemId),
    index('problem_logs_day_idx').on(t.day),
  ],
);

export const problemTags = sqliteTable(
  'problem_tags',
  {
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    tag: text('tag').notNull(),
  },
  // PK leads with problem_id, so it doubles as the FK index; tag index serves topic coverage.
  (t) => [primaryKey({ columns: [t.problemId, t.tag] }), index('problem_tags_tag_idx').on(t.tag)],
);

/** One revisit slot per problem (1 → 3 → 7 → 14 → 30 days). */
export const revisitQueue = sqliteTable(
  'revisit_queue',
  {
    id: id(),
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    dueDay: text('due_day').notNull(),
    intervalDays: integer('interval_days').notNull().default(1),
    lastResult: text('last_result', { enum: ['nailed', 'struggled'] }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('revisit_queue_problem_uq').on(t.problemId),
    index('revisit_queue_due_day_idx').on(t.dueDay),
  ],
);

export const prepItems = sqliteTable(
  'prep_items',
  {
    id: id(),
    track: text('track', { enum: ['aptitude', 'sql', 'core_cs', 'java'] }).notNull(),
    section: text('section').notNull(),
    title: text('title').notNull(),
    status: text('status', { enum: ['not_started', 'learning', 'done'] })
      .notNull()
      .default('not_started'),
    notes: text('notes'),
    sortOrder: sortOrder(),
    ...timestamps,
  },
  (t) => [index('prep_items_track_idx').on(t.track)],
);

/** Optional curated lists (NeetCode 150, Blind 75…). */
export const sheets = sqliteTable('sheets', {
  id: id(),
  name: text('name').notNull(),
  ...timestamps,
});

export const sheetItems = sqliteTable(
  'sheet_items',
  {
    id: id(),
    sheetId: text('sheet_id')
      .notNull()
      .references(() => sheets.id, { onDelete: 'cascade' }),
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    section: text('section'),
    sortOrder: sortOrder(),
    ...timestamps,
  },
  (t) => [
    index('sheet_items_sheet_idx').on(t.sheetId),
    index('sheet_items_problem_idx').on(t.problemId),
  ],
);
