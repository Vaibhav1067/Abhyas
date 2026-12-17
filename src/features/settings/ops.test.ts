import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { runSeeds } from '@/db/seed/runner';
import { buildBackup, parseBackup } from '@/domain/backup';
import { goalDefaults } from '@/domain/goals';
import { readSettings } from '@/domain/settings';
import { presetSplit, withMode } from '@/domain/split';

import {
  completeOnboarding,
  ensureTargets,
  exportTables,
  replaceAllData,
  resetAllData,
  saveProfile,
  saveSplit,
  setSetting,
  TABLE_COLUMNS,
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

const targets = (db: Db) =>
  db.select().from(schema.dailyTargets).orderBy(schema.dailyTargets.day).all();
const settingsOf = (db: Db) => readSettings(db.select().from(schema.settings).all());

describe('daily targets snapshot', () => {
  it('ensureTargets writes defaults once and never overwrites', () => {
    const db = freshDb();
    ensureTargets(db, '2026-12-17');
    expect(targets(db)[0]).toMatchObject({
      day: '2026-12-17',
      proteinGoalG: goalDefaults.proteinGoalG,
    });
    saveProfile(db, { proteinGoalG: 150 }, '2026-12-17');
    ensureTargets(db, '2026-12-17');
    expect(targets(db)[0].proteinGoalG).toBe(150);
  });

  it('a goal change rewrites today only, never a past day', () => {
    const db = freshDb();
    saveProfile(db, { proteinGoalG: 120 }, '2026-12-16');
    saveProfile(db, { proteinGoalG: 140 }, '2026-12-17');
    saveProfile(db, { proteinGoalG: 150 }, '2026-12-17');
    expect(targets(db).map((t) => [t.day, t.proteinGoalG])).toEqual([
      ['2026-12-16', 120],
      ['2026-12-17', 150],
    ]);
  });
});

describe('saveSplit', () => {
  it('creates one active program with its days', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), '2026-12-17');
    expect(db.select().from(schema.programs).all()).toEqual([
      expect.objectContaining({ isActive: true, mode: 'fixed_weekdays' }),
    ]);
    expect(db.select().from(schema.programDays).all()).toHaveLength(7);
    expect(db.select().from(schema.profile).get()).toMatchObject({ trainingDaysPerWeek: 6 });
  });

  it('edits in place: keeps day ids, drops removed days, tracks the rotation', () => {
    const db = freshDb();
    const id = saveSplit(db, presetSplit('pplRotation'), '2026-12-17');
    const days = db.select().from(schema.programDays).orderBy(schema.programDays.sortOrder).all();
    db.update(schema.rotationState).set({ currentDayOrder: 3 }).run();

    const edited = {
      name: 'PPL',
      mode: 'rotation' as const,
      days: days
        .slice(0, 3)
        .map((d) => ({ id: d.id, name: d.name, kind: d.kind, weekday: d.weekday })),
    };
    edited.days[0].name = 'Push heavy';
    expect(saveSplit(db, edited, '2026-12-18')).toBe(id);

    const after = db.select().from(schema.programDays).orderBy(schema.programDays.sortOrder).all();
    expect(after.map((d) => d.id)).toEqual(days.slice(0, 3).map((d) => d.id));
    expect(after[0].name).toBe('Push heavy');
    // was on day 4 of 4; the cycle is now 3 long, so it wraps to the start
    expect(db.select().from(schema.rotationState).get()?.currentDayOrder).toBe(0);
  });

  it('switching to fixed weekdays drops the rotation state', () => {
    const db = freshDb();
    const r = presetSplit('pplRotation');
    saveSplit(db, r, '2026-12-17');
    saveSplit(db, withMode(r, 'fixed_weekdays'), '2026-12-17');
    expect(db.select().from(schema.rotationState).all()).toEqual([]);
    expect(db.select().from(schema.programs).all()).toHaveLength(1);
  });

  it('refuses an invalid split', () => {
    const db = freshDb();
    expect(() => saveSplit(db, { ...presetSplit('bro'), name: ' ' }, '2026-12-17')).toThrow();
    expect(db.select().from(schema.programs).all()).toEqual([]);
  });
});

it('completeOnboarding writes everything and marks it done', () => {
  const db = freshDb();
  completeOnboarding(
    db,
    {
      profile: {
        name: 'V',
        bodyWeightKg: 70,
        proteinGoalG: 112,
        waterGoalMl: 3000,
        dsaTarget: 200,
        dsaTargetDate: '2027-05-01',
        dsaLanguage: 'Java',
      },
      settings: {
        modules: { gym: true, protein: true, dsa: false, habits: true, deadlines: false },
        dsaSolvedBefore: 40,
      },
      split: presetSplit('bro'),
      plates: [{ kg: 20, count: 4 }],
    },
    '2026-12-17',
  );
  const s = settingsOf(db);
  expect(s.onboarded).toBe(true);
  expect(s.modules.dsa).toBe(false);
  expect(s.dsaSolvedBefore).toBe(40);
  expect(db.select().from(schema.gymPlates).all()).toEqual([
    expect.objectContaining({ kg: 20, count: 4 }),
  ]);
  expect(targets(db)[0]).toMatchObject({ day: '2026-12-17', proteinGoalG: 112 });
});

describe('backup round trip', () => {
  function seeded() {
    const db = freshDb();
    completeOnboarding(
      db,
      {
        profile: {
          name: 'V',
          bodyWeightKg: 70.5,
          proteinGoalG: 112,
          waterGoalMl: 3000,
          dsaTarget: 200,
          dsaTargetDate: '2027-05-01',
          dsaLanguage: 'Java',
        },
        settings: { theme: 'night' },
        split: presetSplit('pplRotation'),
        plates: [{ kg: 2.5, count: 6 }],
      },
      '2026-12-17',
    );
    return db;
  }

  it('export → JSON → parse → replace gives back identical data', () => {
    const a = seeded();
    const text = JSON.stringify(buildBackup(exportTables(a), '0.1.0'));
    const parsed = parseBackup(text, { columns: TABLE_COLUMNS });
    if (!parsed.ok) throw new Error(parsed.problem);

    const b = freshDb();
    replaceAllData(b, parsed.backup.tables);
    expect(exportTables(b)).toEqual(exportTables(a));
    expect(settingsOf(b).theme).toBe('night');
  });

  it('an older-schema backup with no migration step still restores', () => {
    const a = seeded();
    const old = { ...buildBackup(exportTables(a), '0.0.1'), schemaVersion: 1 };
    const parsed = parseBackup(JSON.stringify(old), {
      columns: TABLE_COLUMNS,
      schemaVersion: 2,
      migrations: {},
    });
    if (!parsed.ok) throw new Error(parsed.problem);
    const b = freshDb();
    replaceAllData(b, parsed.backup.tables);
    expect(exportTables(b)).toEqual(exportTables(a));
  });

  it('a backup with missing or empty tables restores them as empty, then reseeds', () => {
    const a = seeded();
    const { settings, profile } = exportTables(a);
    const text = JSON.stringify(buildBackup({ settings, profile, programs: [] }, '0.1.0'));
    const parsed = parseBackup(text, { columns: TABLE_COLUMNS });
    if (!parsed.ok) throw new Error(parsed.problem);
    replaceAllData(a, parsed.backup.tables);
    expect(settingsOf(a).theme).toBe('night');
    expect(a.select().from(schema.programs).all()).toEqual([]);
    expect(a.select().from(schema.categories).all().length).toBeGreaterThan(0);
  });

  it('a value of the wrong type is rejected before anything is written, naming the column', () => {
    const tables = exportTables(seeded());
    tables.profile = [{ ...tables.profile[0], proteinGoalG: '120g' }];
    const text = JSON.stringify(buildBackup(tables, '0.1.0'));
    expect(parseBackup(text, { columns: TABLE_COLUMNS })).toEqual({
      ok: false,
      problem: 'badValue',
      table: 'profile',
      column: 'proteinGoalG',
    });
  });

  it('a backup that breaks a foreign key changes nothing', () => {
    const db = seeded();
    const before = exportTables(db);
    const tables = exportTables(db);
    tables.program_days = [{ ...tables.program_days[0], programId: 'missing' }];
    expect(() => replaceAllData(db, tables)).toThrow(/foreign key/);
    expect(exportTables(db)).toEqual(before);
  });

  it('a backup with a bad row (NOT NULL) changes nothing', () => {
    const db = seeded();
    const before = exportTables(db);
    expect(() => replaceAllData(db, { habits: [{ id: 'x' }] })).toThrow();
    expect(exportTables(db)).toEqual(before);
  });

  it('foreign keys are on again after an import', () => {
    const db = seeded();
    replaceAllData(db, exportTables(db));
    expect(() =>
      db.insert(schema.subtasks).values({ id: 'x', taskId: 'missing', title: 't' }).run(),
    ).toThrow(/FOREIGN KEY/);
  });
});

it('resetAllData empties everything but restores seed data, so onboarding starts again', () => {
  const db = freshDb();
  setSetting(db, 'onboarded', true);
  saveSplit(db, presetSplit('bro'), '2026-12-17');
  resetAllData(db);
  expect(settingsOf(db).onboarded).toBe(false);
  expect(db.select().from(schema.programs).all()).toEqual([]);
  expect(db.select().from(schema.categories).all().length).toBeGreaterThan(0);
});
