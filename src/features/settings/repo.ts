/** The only door from screens to settings/profile/split data: live hooks + writes on the app db. */
import { asc, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import type { Tables } from '@/domain/backup';
import type { ProfileGoals } from '@/domain/goals';
import { type AppSettings, readSettings, type SettingKey } from '@/domain/settings';
import type { Split } from '@/domain/split';
import { dayKey } from '@/utils/dates';

import * as ops from './ops';

export function useSettings(): { settings: AppSettings; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(db.select().from(schema.settings));
  const settings = useMemo(() => readSettings(data ?? []), [data]);
  return { settings, loaded: updatedAt !== undefined };
}

export function useProfile() {
  const { data, updatedAt } = useLiveQuery(db.select().from(schema.profile));
  return { profile: data?.[0], loaded: updatedAt !== undefined };
}

/** The active program as an editable split (null if none), plus the gym's plates. */
export function useActiveSplit(): {
  split: Split | null;
  plates: { kg: number; count: number }[];
  loaded: boolean;
} {
  const programs = useLiveQuery(
    db.select().from(schema.programs).where(eq(schema.programs.isActive, true)),
  );
  const program = programs.data?.[0];
  // joined on the active flag (not on program id) so programs and days arrive in the same query
  // tick: a form seeded from this never sees the program before its days
  const days = useLiveQuery(
    db
      .select({ day: schema.programDays })
      .from(schema.programDays)
      .innerJoin(schema.programs, eq(schema.programDays.programId, schema.programs.id))
      .where(eq(schema.programs.isActive, true))
      .orderBy(asc(schema.programDays.sortOrder)),
  );
  const plates = useLiveQuery(db.select().from(schema.gymPlates).orderBy(asc(schema.gymPlates.kg)));
  const split = useMemo<Split | null>(
    () =>
      program
        ? {
            name: program.name,
            mode: program.mode,
            days: (days.data ?? []).map(({ day: d }) => ({
              id: d.id,
              name: d.name,
              kind: d.kind,
              weekday: d.weekday,
            })),
          }
        : null,
    [program, days.data],
  );
  return {
    split,
    plates: (plates.data ?? []).map((p) => ({ kg: p.kg, count: p.count })),
    loaded:
      programs.updatedAt !== undefined &&
      days.updatedAt !== undefined &&
      plates.updatedAt !== undefined,
  };
}

export const setSetting = <K extends SettingKey>(key: K, value: AppSettings[K]) =>
  ops.setSetting(db, key, value);
export const saveProfile = (patch: Partial<ProfileGoals>) => ops.saveProfile(db, patch, dayKey());
export const saveSplit = (split: Split) => ops.saveSplit(db, split, dayKey());
export const savePlates = (plates: { kg: number; count: number }[]) => ops.savePlates(db, plates);
export const completeOnboarding = (r: ops.OnboardingResult) =>
  ops.completeOnboarding(db, r, dayKey());
export const ensureTodayTargets = () => ops.ensureTargets(db, dayKey());
export const resetAllData = () => ops.resetAllData(db);
export const exportTables = () => ops.exportTables(db);
export const replaceAllData = (tables: Tables) => ops.replaceAllData(db, tables);
export { TABLE_COLUMNS } from './ops';
