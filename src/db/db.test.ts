import Database from 'better-sqlite3';
import { count } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import path from 'path';

import { newId } from '../utils/ids';
import * as schema from './schema';
import { categorySeeds } from './seed/categories';
import { runSeeds, seedSteps } from './seed/runner';

// Same schema and the same generated SQL the app runs, on an in-memory SQLite.
function freshDb() {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, 'migrations') });
  // Same order as client.ts: FKs on only after migrating.
  sqlite.pragma('foreign_keys = ON');
  return { sqlite, db };
}

const tableConfigs = Object.values(schema).flatMap((v) =>
  v instanceof SQLiteTable ? [getTableConfig(v)] : [],
);

const countCategories = (db: ReturnType<typeof freshDb>['db']) =>
  db.select({ n: count() }).from(schema.categories).get()?.n;

describe('seed runner', () => {
  it('seeds default categories and records the version', () => {
    const { db } = freshDb();
    const latest = seedSteps[seedSteps.length - 1].version;
    expect(runSeeds(db)).toBe(latest);
    expect(countCategories(db)).toBe(categorySeeds.length);
    expect(db.select().from(schema.seedMeta).all()).toEqual([
      expect.objectContaining({ id: 1, version: latest }),
    ]);
  });

  it('is idempotent: running twice never duplicates', () => {
    const { db } = freshDb();
    runSeeds(db);
    runSeeds(db);
    expect(countCategories(db)).toBe(6);
  });

  it('does not duplicate even if seed_meta is lost (fixed seed ids)', () => {
    const { db } = freshDb();
    runSeeds(db);
    db.delete(schema.seedMeta).run();
    runSeeds(db);
    expect(countCategories(db)).toBe(6);
  });

  it('runs only steps newer than the stored version, in order', () => {
    const { db } = freshDb();
    const ran: number[] = [];
    const steps = [3, 1, 2].map((version) => ({ version, apply: () => void ran.push(version) }));
    expect(runSeeds(db, steps.slice(1))).toBe(2);
    expect(runSeeds(db, steps)).toBe(3);
    expect(ran).toEqual([1, 2, 3]);
  });

  it('rolls back a failed step and keeps the old version', () => {
    const { db } = freshDb();
    const boom = {
      version: 2,
      apply: () => {
        throw new Error('bad seed');
      },
    };
    expect(() => runSeeds(db, [...seedSteps, boom])).toThrow('bad seed');
    expect(countCategories(db)).toBe(0);
    expect(db.select().from(schema.seedMeta).get()).toBeUndefined();
  });

  it('shipped step versions are strictly increasing', () => {
    const versions = seedSteps.map((s) => s.version);
    expect(versions).toEqual([...new Set(versions)].sort((a, b) => a - b));
  });
});

describe('schema sanity', () => {
  const { sqlite } = freshDb();
  const tables = (
    sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'",
      )
      .all() as { name: string }[]
  ).map((t) => t.name);

  /** Columns that lead some index (incl. PK/unique autoindexes), i.e. usable for lookups. */
  const leadingIndexed = (table: string) =>
    new Set(
      (sqlite.pragma(`index_list('${table}')`) as { name: string }[]).map(
        (i) => (sqlite.pragma(`index_info('${i.name}')`) as { name: string }[])[0].name,
      ),
    );

  it('migration creates every schema table', () => {
    const declared = tableConfigs.map((t) => t.name);
    expect(tables.sort()).toEqual(declared.sort());
  });

  // State columns, never grouped or filtered by day.
  const notGrouped = new Set(['programs.started_day', 'rotation_state.updated_day']);

  it.each(tables)('%s: every day and foreign-key column leads an index', (table) => {
    const cols = (sqlite.pragma(`table_info('${table}')`) as { name: string; pk: number }[]).map(
      (c) => c.name,
    );
    const fks = (sqlite.pragma(`foreign_key_list('${table}')`) as { from: string }[]).map(
      (f) => f.from,
    );
    const pk = (sqlite.pragma(`table_info('${table}')`) as { name: string; pk: number }[])
      .filter((c) => c.pk === 1)
      .map((c) => c.name);
    const indexed = new Set([...leadingIndexed(table), ...pk]);
    const days = cols.filter(
      (c) => (c === 'day' || c.endsWith('_day')) && !notGrouped.has(`${table}.${c}`),
    );
    const needed = [...days, ...fks];
    expect(needed.filter((c) => !indexed.has(c))).toEqual([]);
  });

  it('timestamps are on every table except pure join tables', () => {
    const missing = tableConfigs
      .filter((t) => t.name !== 'problem_tags' && !t.columns.some((c) => c.name === 'created_at'))
      .map((t) => t.name);
    expect(missing).toEqual([]);
  });

  it('enforces foreign keys', () => {
    const { db } = freshDb();
    expect(() =>
      db.insert(schema.subtasks).values({ id: 'x', taskId: 'missing', title: 't' }).run(),
    ).toThrow(/FOREIGN KEY/);
  });

  it('single-row tables reject a second row', () => {
    const { db } = freshDb();
    expect(() => db.insert(schema.profile).values({ id: 2 }).run()).toThrow(/CHECK/);
  });
});

describe('ids', () => {
  it('newId gives distinct v4 UUIDs', () => {
    const a = newId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newId()).not.toBe(a);
  });
});
