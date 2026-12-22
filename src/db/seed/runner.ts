import { sql } from 'drizzle-orm';
import type { BaseSQLiteDatabase, SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as schema from '../schema';
import { categorySeeds } from './categories';
import { exerciseSeeds } from './exercises';
import { foodServingSeeds, foodSeeds } from './foods';
import { prepSeeds } from './prep';
import { problemSeeds, problemTagSeeds, sheetItemSeeds, sheetSeeds } from './problems';

/** Any synchronous Drizzle SQLite db with our schema: expo-sqlite in the app, better-sqlite3 in Jest. */
export type SeedDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>;
type Tx = Parameters<Parameters<SeedDb['transaction']>[0]>[0];

export type SeedStep = {
  /** Strictly increasing; a step runs once, when seed_meta.version is below it. */
  version: number;
  apply: (tx: Tx) => void;
};

/** Rows carry fixed ids, so even a re-applied step cannot duplicate them. */
function insertMissing<T extends SQLiteTable>(tx: Tx, table: T, rows: T['$inferInsert'][]) {
  if (rows.length) tx.insert(table).values(rows).onConflictDoNothing().run();
}

/** Append new steps for later milestones (foods, exercises, problems, prep); never edit shipped ones. */
export const seedSteps: SeedStep[] = [
  { version: 1, apply: (tx) => insertMissing(tx, schema.categories, categorySeeds) },
  {
    version: 2,
    apply: (tx) => {
      // foods point at their default serving and servings at their food: check FKs at commit
      tx.run(sql`PRAGMA defer_foreign_keys = ON`);
      insertMissing(tx, schema.foods, foodSeeds);
      insertMissing(tx, schema.foodServings, foodServingSeeds);
    },
  },
  { version: 3, apply: (tx) => insertMissing(tx, schema.exercises, exerciseSeeds) },
  {
    version: 4,
    apply: (tx) => {
      insertMissing(tx, schema.problems, problemSeeds);
      insertMissing(tx, schema.problemTags, problemTagSeeds);
      insertMissing(tx, schema.sheets, sheetSeeds);
      insertMissing(tx, schema.sheetItems, sheetItemSeeds);
      insertMissing(tx, schema.prepItems, prepSeeds);
    },
  },
];

/** Applies pending seed steps in one transaction and returns the resulting seed version. */
export function runSeeds(db: SeedDb, steps: SeedStep[] = seedSteps): number {
  return db.transaction((tx) => {
    const current = tx.select().from(schema.seedMeta).get()?.version ?? 0;
    const pending = steps.filter((s) => s.version > current).sort((a, b) => a.version - b.version);
    if (!pending.length) return current;

    for (const step of pending) step.apply(tx);
    const version = pending[pending.length - 1].version;
    tx.insert(schema.seedMeta)
      .values({ id: 1, version })
      .onConflictDoUpdate({ target: schema.seedMeta.id, set: { version, updatedAt: Date.now() } })
      .run();
    return version;
  });
}
