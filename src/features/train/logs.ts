/** Body weight, measurements and cardio writes (spec §7.2: Body, Cardio). Tested on better-sqlite3. */
import { eq } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import type { DayKey } from '@/utils/dates';
import { newId } from '@/utils/ids';

type SyncDb = SeedDb;
const { bodyWeightLog, bodyMeasurements, cardioLog } = schema;

export const BODY_KG = { min: 20, max: 400 } as const;
export const MEASURE_CM = { min: 10, max: 300 } as const;
export const CARDIO_MIN = { min: 1, max: 1440 } as const;
export const CARDIO_KM_MAX = 1000;
export const CARDIO_TYPES = ['run', 'walk', 'cycle', 'row', 'swim', 'other'] as const;

const inRange = (v: number, r: { min: number; max: number }) => v >= r.min && v <= r.max;

function checkDay(day: DayKey, today: DayKey) {
  if (day > today) throw new Error('no logging in the future');
}

/** Adds a weigh-in, or edits one when `id` is given. */
export function saveBodyWeight(
  d: SyncDb,
  e: { day: DayKey; weightKg: number; today: DayKey },
  id?: string,
): string {
  checkDay(e.day, e.today);
  if (!inRange(e.weightKg, BODY_KG)) throw new Error('body weight out of range');
  const row = { day: e.day, weightKg: Math.round(e.weightKg * 10) / 10 };
  if (id) {
    d.update(bodyWeightLog).set(row).where(eq(bodyWeightLog.id, id)).run();
    return id;
  }
  const newRow = { id: newId(), ...row };
  d.insert(bodyWeightLog).values(newRow).run();
  return newRow.id;
}

export function setBodyWeightDeleted(d: SyncDb, id: string, deleted: boolean) {
  d.update(bodyWeightLog)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(eq(bodyWeightLog.id, id))
    .run();
}

export const MEASURE_KEYS = ['waistCm', 'chestCm', 'armCm', 'thighCm', 'hipCm', 'neckCm'] as const;
export type MeasureKey = (typeof MEASURE_KEYS)[number];
export type Measures = Partial<Record<MeasureKey, number | null>>;

/** One set of tape measurements (any subset, at least one). */
export function saveMeasurements(d: SyncDb, e: { day: DayKey; today: DayKey; values: Measures }) {
  checkDay(e.day, e.today);
  const given = MEASURE_KEYS.filter((k) => e.values[k] != null);
  if (!given.length) throw new Error('no measurements');
  if (given.some((k) => !inRange(e.values[k]!, MEASURE_CM)))
    throw new Error('measurement out of range');
  const id = newId();
  d.insert(bodyMeasurements)
    .values({ id, day: e.day, ...Object.fromEntries(given.map((k) => [k, e.values[k]])) })
    .run();
  return id;
}

export function setMeasurementDeleted(d: SyncDb, id: string, deleted: boolean) {
  d.update(bodyMeasurements)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(eq(bodyMeasurements.id, id))
    .run();
}

export function logCardio(
  d: SyncDb,
  e: { day: DayKey; today: DayKey; type: string; minutes: number; distanceKm: number | null },
): string {
  checkDay(e.day, e.today);
  if (!(CARDIO_TYPES as readonly string[]).includes(e.type)) throw new Error('unknown cardio type');
  if (!inRange(e.minutes, CARDIO_MIN)) throw new Error('minutes out of range');
  if (e.distanceKm !== null && !(e.distanceKm > 0 && e.distanceKm <= CARDIO_KM_MAX)) {
    throw new Error('distance out of range');
  }
  const id = newId();
  d.insert(cardioLog)
    .values({ id, day: e.day, type: e.type, minutes: e.minutes, distanceKm: e.distanceKm })
    .run();
  return id;
}

export function setCardioDeleted(d: SyncDb, id: string, deleted: boolean) {
  d.update(cardioLog)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(eq(cardioLog.id, id))
    .run();
}
