/**
 * Settings/profile/split/backup writes, against any synchronous Drizzle db: expo-sqlite in the
 * app (bound in repo.ts), better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { type Column, eq, getTableColumns, sql } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as schema from '@/db/schema';
import { runSeeds, type SeedDb } from '@/db/seed/runner';
import type { ColumnSpec, Tables } from '@/domain/backup';
import { type ProfileGoals, targetsFromProfile } from '@/domain/goals';
import { type AppSettings, type SettingKey } from '@/domain/settings';
import { type Split, splitProblem, trainingDaysPerWeek } from '@/domain/split';
import type { DayKey } from '@/utils/dates';
import { newId } from '@/utils/ids';

export type SyncDb = SeedDb;

/** Every table in the schema, by SQL name. */
export const TABLES: { name: string; table: SQLiteTable }[] = Object.values(schema).flatMap((t) =>
  t instanceof SQLiteTable ? [{ name: getTableConfig(t).name, table: t }] : [],
);

function columnSpec(c: Column): ColumnSpec {
  const type =
    c.dataType === 'number'
      ? c.columnType === 'SQLiteInteger'
        ? 'integer'
        : 'real'
      : c.dataType === 'string'
        ? 'text'
        : c.dataType === 'boolean' || c.dataType === 'json'
          ? c.dataType
          : 'any';
  return { type, notNull: c.notNull, hasDefault: c.hasDefault };
}

/** What a backup row may hold, per table: column keys (Drizzle names) with type and nullability. */
export const TABLE_COLUMNS: Record<string, Record<string, ColumnSpec>> = Object.fromEntries(
  TABLES.map(({ name, table }) => [
    name,
    Object.fromEntries(Object.entries(getTableColumns(table)).map(([k, c]) => [k, columnSpec(c)])),
  ]),
);

export function setSetting<K extends SettingKey>(d: SyncDb, key: K, value: AppSettings[K]) {
  // the value column is NOT NULL: a null setting is no row, read back as its default (null)
  if (value === null) {
    d.delete(schema.settings).where(eq(schema.settings.key, key)).run();
    return;
  }
  d.insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: Date.now() } })
    .run();
}

/** Today's goals snapshot: overwritten while today lasts, never for past days (spec §12). */
export function snapshotTargets(d: SyncDb, today: DayKey) {
  const t = targetsFromProfile(d.select().from(schema.profile).get());
  d.insert(schema.dailyTargets)
    .values({ day: today, ...t })
    .onConflictDoUpdate({ target: schema.dailyTargets.day, set: { ...t, updatedAt: Date.now() } })
    .run();
}

/** On app open: make sure today has a snapshot, without touching one that exists. */
export function ensureTargets(d: SyncDb, today: DayKey) {
  const t = targetsFromProfile(d.select().from(schema.profile).get());
  d.insert(schema.dailyTargets)
    .values({ day: today, ...t })
    .onConflictDoNothing()
    .run();
}

type ProfilePatch = Partial<ProfileGoals> & { trainingDaysPerWeek?: number; split?: string };

/** Upsert the single profile row, then re-snapshot today's goals. */
export function saveProfile(d: SyncDb, patch: ProfilePatch, today: DayKey) {
  d.transaction((tx) => {
    tx.insert(schema.profile)
      .values({ id: 1, ...patch })
      .onConflictDoUpdate({ target: schema.profile.id, set: { ...patch, updatedAt: Date.now() } })
      .run();
    snapshotTargets(tx, today);
  });
}

/**
 * Saves the split as the active program. Edits happen in place (same program, day ids kept) so
 * workouts stay linked to their program day; days removed from the split are deleted.
 */
export function saveSplit(d: SyncDb, split: Split, today: DayKey): string {
  const problem = splitProblem(split);
  if (problem) throw new Error(`invalid split: ${problem}`);
  return d.transaction((tx) => {
    const active = tx
      .select()
      .from(schema.programs)
      .where(eq(schema.programs.isActive, true))
      .get();
    const programId = active?.id ?? newId();
    if (active) {
      tx.update(schema.programs)
        .set({ name: split.name.trim(), mode: split.mode })
        .where(eq(schema.programs.id, programId))
        .run();
    } else {
      tx.insert(schema.programs)
        .values({
          id: programId,
          name: split.name.trim(),
          mode: split.mode,
          isActive: true,
          startedDay: today,
        })
        .run();
    }

    const existing = tx
      .select({ id: schema.programDays.id })
      .from(schema.programDays)
      .where(eq(schema.programDays.programId, programId))
      .all();
    const keep = new Set(split.days.flatMap((day) => (day.id ? [day.id] : [])));
    for (const { id } of existing) {
      if (!keep.has(id)) tx.delete(schema.programDays).where(eq(schema.programDays.id, id)).run();
    }
    split.days.forEach((day, i) => {
      const values = { name: day.name.trim(), kind: day.kind, weekday: day.weekday, sortOrder: i };
      if (day.id && existing.some((e) => e.id === day.id)) {
        tx.update(schema.programDays).set(values).where(eq(schema.programDays.id, day.id)).run();
      } else {
        tx.insert(schema.programDays)
          .values({ ...values, programId })
          .run();
      }
    });

    if (split.mode === 'rotation') {
      // keep the user's place in the cycle; wrap if the cycle got shorter
      const state = tx
        .select()
        .from(schema.rotationState)
        .where(eq(schema.rotationState.programId, programId))
        .get();
      const current = (state?.currentDayOrder ?? 0) % split.days.length;
      tx.insert(schema.rotationState)
        .values({ programId, currentDayOrder: current, updatedDay: today })
        .onConflictDoUpdate({
          target: schema.rotationState.programId,
          set: { currentDayOrder: current, updatedAt: Date.now() },
        })
        .run();
    } else {
      tx.delete(schema.rotationState).where(eq(schema.rotationState.programId, programId)).run();
    }

    tx.insert(schema.profile)
      .values({ id: 1, split: split.name.trim(), trainingDaysPerWeek: trainingDaysPerWeek(split) })
      .onConflictDoUpdate({
        target: schema.profile.id,
        set: {
          split: split.name.trim(),
          trainingDaysPerWeek: trainingDaysPerWeek(split),
          updatedAt: Date.now(),
        },
      })
      .run();
    return programId;
  });
}

export function savePlates(d: SyncDb, plates: { kg: number; count: number }[]) {
  d.transaction((tx) => {
    tx.delete(schema.gymPlates).run();
    const rows = plates.filter((p) => p.count > 0);
    if (rows.length) tx.insert(schema.gymPlates).values(rows).run();
  });
}

export type OnboardingResult = {
  profile: ProfileGoals;
  settings: Partial<AppSettings>;
  split: Split | null;
  plates: { kg: number; count: number }[] | null;
};

/** Writes everything onboarding collected, then marks it done, in one transaction. */
export function completeOnboarding(d: SyncDb, r: OnboardingResult, today: DayKey) {
  d.transaction((tx) => {
    saveProfile(tx, r.profile, today);
    for (const [key, value] of Object.entries(r.settings)) {
      setSetting(tx, key as SettingKey, value as AppSettings[SettingKey]);
    }
    if (r.split) saveSplit(tx, r.split, today);
    if (r.plates) savePlates(tx, r.plates);
    setSetting(tx, 'onboarded', true);
  });
}

export function exportTables(d: SyncDb): Tables {
  return Object.fromEntries(TABLES.map(({ name, table }) => [name, d.select().from(table).all()]));
}

/** Rows per INSERT: far below SQLite's bound-variable limit even for wide tables. */
const CHUNK = 100;

/**
 * Replaces every row of every table with the backup's, all or nothing. Foreign keys are checked
 * once at the end (rows arrive in any order); a violation throws inside the transaction, so it
 * rolls back and the current data stays.
 */
export function replaceAllData(d: SyncDb, tables: Tables) {
  d.transaction((tx) => {
    tx.run(sql`PRAGMA defer_foreign_keys = ON`);
    // a WHERE clause turns off SQLite's truncate optimisation, which skips the update hook that
    // live queries listen to: without it screens keep showing the deleted rows
    for (const { table } of TABLES)
      tx.delete(table)
        .where(sql`1`)
        .run();
    for (const { name, table } of TABLES) {
      const rows = tables[name] ?? [];
      for (let i = 0; i < rows.length; i += CHUNK) {
        tx.insert(table)
          .values(rows.slice(i, i + CHUNK) as SQLiteTable['$inferInsert'][])
          .run();
      }
    }
    const broken = tx.all(sql`PRAGMA foreign_key_check`);
    if (broken.length) throw new Error(`backup breaks ${broken.length} foreign keys`);
    // an older backup may predate newer bundled seed data; seed_meta says what it already has
    runSeeds(tx);
  });
}

/** Deletes all data, then restores the bundled seed data. Onboarding starts again. */
export const resetAllData = (d: SyncDb) => replaceAllData(d, {});
