import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { prepSeeds } from '@/db/seed/prep';
import { problemSeeds, seedProblemId, sheetItemSeeds } from '@/db/seed/problems';
import { runSeeds } from '@/db/seed/runner';
import type { LogInput } from '@/domain/code';
import { exportTables, replaceAllData } from '@/features/settings/ops';

import {
  deletePrepItem,
  restoreRevisit,
  reviewProblem,
  saveLog,
  savePrepItem,
  setLogDeleted,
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
const input = (p: Partial<LogInput> = {}): LogInput => ({
  problemId: null,
  lcNumber: null,
  title: '',
  difficulty: 'medium',
  tags: [],
  day: DAY,
  status: 'solved_alone',
  language: 'Java',
  timeMin: 20,
  confidence: 5,
  pattern: '',
  notesMd: '',
  ...p,
});
const queue = (db: Db) => db.select().from(schema.revisitQueue).all();
const tagsOf = (db: Db, id: string) =>
  db
    .select()
    .from(schema.problemTags)
    .where(eq(schema.problemTags.problemId, id))
    .all()
    .map((t) => t.tag)
    .sort();

describe('code seed', () => {
  it('bundles the Blind 75 once, with unique numbers and slugs, as a sheet', () => {
    const db = freshDb();
    expect(problemSeeds).toHaveLength(75);
    expect(new Set(problemSeeds.map((p) => p.lcNumber)).size).toBe(75);
    expect(new Set(problemSeeds.map((p) => p.slug)).size).toBe(75);
    expect(db.select().from(schema.problems).all()).toHaveLength(75);
    expect(db.select().from(schema.sheetItems).all()).toHaveLength(sheetItemSeeds.length);
    expect(db.select().from(schema.prepItems).all()).toHaveLength(prepSeeds.length);
    for (const t of ['aptitude', 'sql', 'core_cs', 'java'])
      expect(prepSeeds.filter((p) => p.track === t).length).toBeGreaterThan(5);
  });

  it('survives a backup round trip without duplicates, and comes back after a reset', () => {
    const db = freshDb();
    saveLog(db, input({ problemId: seedProblemId(1), difficulty: 'easy', tags: ['Hashing'] }));
    const backup = exportTables(db);
    replaceAllData(db, backup);
    expect(exportTables(db)).toEqual(backup);
    replaceAllData(db, {});
    expect(db.select().from(schema.problems).all()).toHaveLength(75);
    expect(db.select().from(schema.problemLogs).all()).toHaveLength(0);
  });
});

describe('saveLog', () => {
  it('logs a bundled problem, sets its difficulty and replaces its tags', () => {
    const db = freshDb();
    const id = seedProblemId(200);
    saveLog(
      db,
      input({ problemId: id, difficulty: 'hard', tags: ['Graphs', 'BFS/DFS', 'Graphs'] }),
    );
    expect(tagsOf(db, id)).toEqual(['BFS/DFS', 'Graphs']);
    expect(
      db.select().from(schema.problems).where(eq(schema.problems.id, id)).get()?.difficulty,
    ).toBe('hard');
    expect(queue(db)).toHaveLength(0); // solved alone, confidence 5
  });

  it('reuses a problem by number or slug, keeping its difficulty and tags', () => {
    const db = freshDb();
    const seeded = tagsOf(db, seedProblemId(1));
    expect(seeded.length).toBeGreaterThan(0);
    saveLog(db, input({ lcNumber: 1, title: 'whatever' }));
    saveLog(db, input({ title: 'Two Sum', tags: ['Math', ...seeded] }));
    expect(tagsOf(db, seedProblemId(1))).toEqual([...seeded, 'Math'].sort());
    expect(
      db
        .select()
        .from(schema.problems)
        .where(eq(schema.problems.id, seedProblemId(1)))
        .get()?.difficulty,
    ).toBe('easy');
    expect(db.select().from(schema.problems).all()).toHaveLength(75);
    expect(
      db
        .select()
        .from(schema.problemLogs)
        .all()
        .every((l) => l.problemId === seedProblemId(1)),
    ).toBe(true);
  });

  it('creates a custom problem with a slug and a link', () => {
    const db = freshDb();
    saveLog(db, input({ lcNumber: 2000, title: 'Reverse Prefix of Word' }));
    const p = db.select().from(schema.problems).where(eq(schema.problems.lcNumber, 2000)).get();
    expect(p).toMatchObject({
      slug: 'reverse-prefix-of-word',
      url: 'https://leetcode.com/problems/reverse-prefix-of-word/',
    });
  });

  it('queues a shaky solve for tomorrow, and a later struggle starts it again', () => {
    const db = freshDb();
    const problemId = seedProblemId(15);
    saveLog(db, input({ problemId, status: 'solved_hint' }));
    reviewProblem(db, problemId, 'nailed', '2026-12-20');
    const logId = saveLog(db, input({ problemId, status: 'attempted', day: '2026-12-22' }));
    expect(queue(db)).toEqual([
      expect.objectContaining({ problemId, dueDay: '2026-12-23', intervalDays: 1 }),
    ]);
    saveLog(db, input({ problemId, status: 'attempted', day: '2026-12-21' }), logId);
    expect(queue(db)).toEqual([
      expect.objectContaining({ problemId, dueDay: '2026-12-22', intervalDays: 1 }),
    ]);
  });

  it('edits a log in place, on its own problem', () => {
    const db = freshDb();
    const logId = saveLog(db, input({ problemId: seedProblemId(70), confidence: 5 }));
    saveLog(
      db,
      input({ problemId: seedProblemId(1), confidence: 2, day: '2026-12-01', notesMd: ' dp ' }),
      logId,
    );
    const rows = db.select().from(schema.problemLogs).all();
    expect(rows).toEqual([
      expect.objectContaining({
        id: logId,
        problemId: seedProblemId(70),
        day: '2026-12-01',
        confidence: 2,
        notesMd: 'dp',
      }),
    ]);
    expect(queue(db)[0]).toMatchObject({ problemId: seedProblemId(70), dueDay: '2026-12-02' });
  });

  it('rejects an invalid log without writing anything', () => {
    const db = freshDb();
    expect(() => saveLog(db, input({ title: ' ' }))).toThrow('invalid log');
    expect(() => saveLog(db, input({ problemId: 'nope' }))).toThrow('unknown problem');
    expect(db.select().from(schema.problemLogs).all()).toHaveLength(0);
  });

  it('soft deletes and restores', () => {
    const db = freshDb();
    const id = saveLog(db, input({ problemId: seedProblemId(1) }));
    setLogDeleted(db, [id], true);
    expect(db.select().from(schema.problemLogs).get()?.deletedAt).not.toBeNull();
    setLogDeleted(db, [id], false);
    expect(db.select().from(schema.problemLogs).get()?.deletedAt).toBeNull();
  });
});

describe('reviewProblem', () => {
  it('nailed climbs the ladder and graduates past 30; undo restores the row', () => {
    const db = freshDb();
    const problemId = seedProblemId(23);
    saveLog(db, input({ problemId, status: 'saw_solution' }));
    const before = reviewProblem(db, problemId, 'nailed', '2026-12-20');
    expect(queue(db)[0]).toMatchObject({
      intervalDays: 3,
      dueDay: '2026-12-23',
      lastResult: 'nailed',
    });
    restoreRevisit(db, before);
    expect(queue(db)[0]).toMatchObject({ intervalDays: 1, dueDay: '2026-12-20', lastResult: null });

    for (const day of ['2026-12-20', '2026-12-23', '2026-12-30', '2027-01-13']) {
      reviewProblem(db, problemId, 'nailed', day);
    }
    expect(queue(db)[0]).toMatchObject({ intervalDays: 30, dueDay: '2027-02-12' });
    const last = reviewProblem(db, problemId, 'nailed', '2027-02-12');
    expect(queue(db)).toHaveLength(0);
    restoreRevisit(db, last);
    expect(queue(db)).toHaveLength(1);
  });

  it('struggled resets to 1 day', () => {
    const db = freshDb();
    const problemId = seedProblemId(23);
    saveLog(db, input({ problemId, status: 'saw_solution' }));
    reviewProblem(db, problemId, 'nailed', '2026-12-20');
    reviewProblem(db, problemId, 'struggled', '2026-12-23');
    expect(queue(db)[0]).toMatchObject({ intervalDays: 1, dueDay: '2026-12-24' });
  });
});

describe('prep items', () => {
  it('adds at the end of the track, edits and deletes', () => {
    const db = freshDb();
    const id = savePrepItem(db, 'sql', {
      section: ' Advanced ',
      title: ' Pivot tables ',
      status: 'not_started',
      notes: '',
    });
    const row = db.select().from(schema.prepItems).where(eq(schema.prepItems.id, id)).get();
    const sqlCount = prepSeeds.filter((p) => p.track === 'sql').length;
    expect(row).toMatchObject({ section: 'Advanced', title: 'Pivot tables', sortOrder: sqlCount });
    savePrepItem(
      db,
      'sql',
      { section: 'Advanced', title: 'Pivot', status: 'done', notes: 'ok' },
      id,
    );
    expect(
      db.select().from(schema.prepItems).where(eq(schema.prepItems.id, id)).get(),
    ).toMatchObject({ title: 'Pivot', status: 'done', notes: 'ok' });
    deletePrepItem(db, id);
    expect(
      db.select().from(schema.prepItems).where(eq(schema.prepItems.id, id)).get(),
    ).toBeUndefined();
    expect(() =>
      savePrepItem(db, 'sql', { section: '', title: 'x', status: 'done', notes: '' }),
    ).toThrow();
  });
});
