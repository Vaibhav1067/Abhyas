/** The only door from Train screens to the DB: live hooks + writes bound to the app db. */
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import type { ExerciseInput } from '@/domain/exercises';
import type { QuickLog } from '@/domain/quicklog';
import type { Overrides, PlanDay } from '@/domain/schedule';
import type { Split } from '@/domain/split';
import { dayKey, type DayKey } from '@/utils/dates';

import * as logs from './logs';
import * as ops from './ops';

const { exercises, programs, programDays, templateExercises: te, rotationState } = schema;
const { workouts, workoutExercises: we, sets } = schema;

export type ExerciseRow = typeof exercises.$inferSelect;
export type SetRow = typeof sets.$inferSelect;

/** The library (not archived), by name. ~90 rows + custom ones: searched in memory. */
export function useExercises(): { list: ExerciseRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db.select().from(exercises).where(eq(exercises.archived, false)).orderBy(asc(exercises.name)),
  );
  return { list: data ?? [], loaded: updatedAt !== undefined };
}

export function useExercise(id: string | undefined): ExerciseRow | undefined {
  const { data } = useLiveQuery(
    db
      .select()
      .from(exercises)
      .where(eq(exercises.id, id ?? '')),
    [id],
  );
  return data?.[0];
}

export type DayItem = {
  id: string;
  exerciseId: string;
  name: string;
  primaryMuscle: string;
  type: string;
  equipment: string | null;
  sortOrder: number;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  restSec: number | null;
  supersetGroup: number | null;
  notes: string | null;
};
export type DayWithItems = PlanDay & { templateId: string | null; items: DayItem[] };

const itemSelect = {
  id: te.id,
  templateId: te.templateId,
  exerciseId: te.exerciseId,
  name: exercises.name,
  primaryMuscle: exercises.primaryMuscle,
  type: exercises.type,
  equipment: exercises.equipment,
  sortOrder: te.sortOrder,
  targetSets: te.targetSets,
  repMin: te.repMin,
  repMax: te.repMax,
  restSec: te.restSec,
  supersetGroup: te.supersetGroup,
  notes: te.notes,
};

/** The active program, its days in order with their template exercises, and the rotation place. */
export function useActivePlan() {
  const prog = useLiveQuery(db.select().from(programs).where(eq(programs.isActive, true)));
  const program = prog.data?.[0] ?? null;
  const dayRows = useLiveQuery(
    db
      .select({ day: programDays })
      .from(programDays)
      .innerJoin(programs, eq(programDays.programId, programs.id))
      .where(eq(programs.isActive, true))
      .orderBy(asc(programDays.sortOrder)),
  );
  const items = useLiveQuery(
    db
      .select(itemSelect)
      .from(te)
      .innerJoin(exercises, eq(te.exerciseId, exercises.id))
      .innerJoin(programDays, eq(programDays.templateId, te.templateId))
      .innerJoin(programs, eq(programDays.programId, programs.id))
      .where(eq(programs.isActive, true))
      .orderBy(asc(te.sortOrder)),
  );
  const rot = useLiveQuery(
    db
      .select({ state: rotationState })
      .from(rotationState)
      .innerJoin(programs, eq(rotationState.programId, programs.id))
      .where(eq(programs.isActive, true)),
  );
  const days = useMemo<DayWithItems[]>(() => {
    const byTemplate = new Map<string, DayItem[]>();
    for (const i of items.data ?? []) {
      const list = byTemplate.get(i.templateId) ?? [];
      list.push(i);
      byTemplate.set(i.templateId, list);
    }
    return (dayRows.data ?? []).map(({ day: d }) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      weekday: d.weekday,
      sortOrder: d.sortOrder,
      templateId: d.templateId,
      items: d.templateId ? (byTemplate.get(d.templateId) ?? []) : [],
    }));
  }, [dayRows.data, items.data]);
  const n = days.length;
  return {
    program,
    days,
    rotationIndex: n ? (rot.data?.[0]?.state.currentDayOrder ?? 0) % n : 0,
    loaded:
      prog.updatedAt !== undefined &&
      dayRows.updatedAt !== undefined &&
      items.updatedAt !== undefined &&
      rot.updatedAt !== undefined,
  };
}

export function usePrograms() {
  const { data } = useLiveQuery(
    db
      .select()
      .from(programs)
      .where(eq(programs.archived, false))
      .orderBy(desc(programs.isActive), asc(programs.createdAt)),
  );
  return data ?? [];
}

/** One split day and its template exercises. */
export function useDayTemplate(dayId: string | undefined) {
  const day = useLiveQuery(
    db
      .select()
      .from(programDays)
      .where(eq(programDays.id, dayId ?? '')),
    [dayId],
  );
  const items = useLiveQuery(
    db
      .select(itemSelect)
      .from(te)
      .innerJoin(exercises, eq(te.exerciseId, exercises.id))
      .innerJoin(programDays, eq(programDays.templateId, te.templateId))
      .where(eq(programDays.id, dayId ?? ''))
      .orderBy(asc(te.sortOrder)),
    [dayId],
  );
  return {
    day: day.data?.[0],
    items: (items.data ?? []) as DayItem[],
    loaded: day.updatedAt !== undefined && items.updatedAt !== undefined,
  };
}

/** Workouts (live and done) between two days, for the week strip and today's card. */
export function useWorkoutsBetween(from: DayKey, to: DayKey) {
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(workouts)
      .where(and(gte(workouts.day, from), lte(workouts.day, to), isNull(workouts.deletedAt)))
      .orderBy(asc(workouts.startedAt)),
    [from, to],
  );
  return { list: data ?? [], loaded: updatedAt !== undefined };
}

export function useActiveWorkout() {
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(workouts)
      .where(and(eq(workouts.status, 'in_progress'), isNull(workouts.deletedAt)))
      .orderBy(desc(workouts.startedAt))
      .limit(1),
  );
  return { workout: data?.[0] ?? null, loaded: updatedAt !== undefined };
}

export type WorkoutExerciseView = {
  id: string;
  exerciseId: string;
  sortOrder: number;
  note: string | null;
  supersetGroup: number | null;
  exercise: ExerciseRow;
  sets: SetRow[];
  /** from the split day's template, if it came from one */
  repMin: number | null;
  repMax: number | null;
  restSec: number | null;
};

/** A workout with its exercises (in order), their sets and their template targets. */
export function useWorkout(id: string | undefined) {
  const w = useLiveQuery(
    db
      .select()
      .from(workouts)
      .where(eq(workouts.id, id ?? '')),
    [id],
  );
  const rows = useLiveQuery(
    db
      .select({ we, exercise: exercises })
      .from(we)
      .innerJoin(exercises, eq(we.exerciseId, exercises.id))
      .where(and(eq(we.workoutId, id ?? ''), isNull(we.deletedAt)))
      .orderBy(asc(we.sortOrder)),
    [id],
  );
  const setRows = useLiveQuery(
    db
      .select({ s: sets })
      .from(sets)
      .innerJoin(we, eq(sets.workoutExerciseId, we.id))
      .where(and(eq(we.workoutId, id ?? ''), isNull(sets.deletedAt)))
      .orderBy(asc(sets.sortOrder)),
    [id],
  );
  const workout = w.data?.[0];
  const targets = useLiveQuery(
    db
      .select()
      .from(te)
      .where(eq(te.templateId, workout?.templateId ?? '')),
    [workout?.templateId],
  );
  const list = useMemo<WorkoutExerciseView[]>(() => {
    const bySet = new Map<string, SetRow[]>();
    for (const { s } of setRows.data ?? []) {
      const l = bySet.get(s.workoutExerciseId) ?? [];
      l.push(s);
      bySet.set(s.workoutExerciseId, l);
    }
    return (rows.data ?? []).map(({ we: x, exercise }) => {
      const t = (targets.data ?? []).find((r) => r.exerciseId === x.exerciseId);
      return {
        id: x.id,
        exerciseId: x.exerciseId,
        sortOrder: x.sortOrder,
        note: x.note,
        supersetGroup: x.supersetGroup,
        exercise,
        sets: bySet.get(x.id) ?? [],
        repMin: t?.repMin ?? null,
        repMax: t?.repMax ?? null,
        restSec: t?.restSec ?? null,
      };
    });
  }, [rows.data, setRows.data, targets.data]);
  return {
    workout,
    exercises: list,
    loaded:
      w.updatedAt !== undefined && rows.updatedAt !== undefined && setRows.updatedAt !== undefined,
  };
}

/** Last finished session's sets per exercise (before `before`), for the PREVIOUS column. */
export function usePreviousSets(exerciseIds: string[], before: number): Map<string, SetRow[]> {
  const key = [...new Set(exerciseIds)].sort().join(',');
  const { data } = useLiveQuery(
    db
      .select({ s: sets, exerciseId: we.exerciseId, workoutId: workouts.id })
      // FROM workouts on purpose: a live query re-runs when its FROM table is written, and ticking
      // or stepping a set would re-read every past set of the workout's exercises
      .from(workouts)
      .innerJoin(we, eq(we.workoutId, workouts.id))
      .innerJoin(sets, eq(sets.workoutExerciseId, we.id))
      .where(
        and(
          inArray(we.exerciseId, key ? key.split(',') : ['']),
          eq(workouts.status, 'done'),
          lt(workouts.startedAt, before),
          isNull(workouts.deletedAt),
          isNull(we.deletedAt),
          isNull(sets.deletedAt),
          eq(sets.completed, true),
        ),
      )
      .orderBy(desc(workouts.startedAt), asc(we.sortOrder), asc(sets.sortOrder)),
    [key, before],
  );
  return useMemo(() => {
    const out = new Map<string, SetRow[]>();
    const weOf = new Map<string, string>();
    for (const r of data ?? []) {
      // only the newest session counts: the first workout exercise seen for each exercise
      const first = weOf.get(r.exerciseId);
      if (first === undefined) weOf.set(r.exerciseId, r.s.workoutExerciseId);
      else if (first !== r.s.workoutExerciseId) continue;
      const l = out.get(r.exerciseId) ?? [];
      l.push(r.s);
      out.set(r.exerciseId, l);
    }
    return out;
  }, [data]);
}

export function usePlates(): { kg: number; count: number }[] {
  const { data } = useLiveQuery(
    db.select().from(schema.gymPlates).orderBy(asc(schema.gymPlates.kg)),
  );
  return useMemo(() => (data ?? []).map((p) => ({ kg: p.kg, count: p.count })), [data]);
}

/** One finished working-or-warm-up set with what the history charts need. */
export type DoneSetRow = SetRow & {
  workoutId: string;
  day: DayKey;
  startedAt: number;
  programDayId: string | null;
  exerciseId: string;
  primaryMuscle: string;
  /** muscles that helped */
  helpers: string[];
  type: string;
  isPr: boolean;
};

/** Completed sets of finished workouts since `from` (history charts, bests this month). */
export function useDoneSets(from: DayKey): DoneSetRow[] {
  // a live query only re-runs when its FROM table changes, and finishing or deleting a workout may
  // write no set: `finished` is a new array after every workout write, which re-runs the query below
  const { data: finished } = useLiveQuery(
    db
      .select({ id: workouts.id })
      .from(workouts)
      .where(and(gte(workouts.day, from), eq(workouts.status, 'done'), isNull(workouts.deletedAt))),
    [from],
  );
  const { data } = useLiveQuery(
    db
      .select({
        s: sets,
        workoutId: workouts.id,
        day: workouts.day,
        startedAt: workouts.startedAt,
        programDayId: workouts.programDayId,
        exerciseId: exercises.id,
        primaryMuscle: exercises.primaryMuscle,
        helpers: exercises.secondaryMuscles,
        type: exercises.type,
      })
      .from(sets)
      .innerJoin(we, eq(sets.workoutExerciseId, we.id))
      .innerJoin(workouts, eq(we.workoutId, workouts.id))
      .innerJoin(exercises, eq(we.exerciseId, exercises.id))
      .where(
        and(
          gte(workouts.day, from),
          eq(workouts.status, 'done'),
          isNull(workouts.deletedAt),
          isNull(we.deletedAt),
          isNull(sets.deletedAt),
          eq(sets.completed, true),
        ),
      ),
    [from, finished],
  );
  return useMemo(
    () =>
      (data ?? []).map(({ s, ...r }) => ({
        ...s,
        ...r,
        isPr: s.isPrWeight || s.isPrE1rm || s.isPrReps,
      })),
    [data],
  );
}

export type HistoryRow = typeof workouts.$inferSelect & {
  dayName: string | null;
  sets: number;
  prs: number;
};

/** Finished workouts, newest first, with their split day name and set / record counts. */
export function useHistory(): { list: HistoryRow[]; loaded: boolean } {
  const w = useLiveQuery(
    db
      .select({ w: workouts, dayName: programDays.name })
      .from(workouts)
      .leftJoin(programDays, eq(workouts.programDayId, programDays.id))
      .where(and(eq(workouts.status, 'done'), isNull(workouts.deletedAt)))
      .orderBy(desc(workouts.startedAt)),
  );
  const counts = useLiveQuery(
    db
      .select({
        workoutId: we.workoutId,
        sets: count(),
        prs: sql<number>`sum(${sets.isPrWeight} or ${sets.isPrE1rm} or ${sets.isPrReps})`,
      })
      .from(sets)
      .innerJoin(we, eq(sets.workoutExerciseId, we.id))
      .where(and(isNull(sets.deletedAt), isNull(we.deletedAt), eq(sets.completed, true)))
      .groupBy(we.workoutId),
  );
  const list = useMemo(() => {
    const by = new Map((counts.data ?? []).map((r) => [r.workoutId, r]));
    return (w.data ?? []).map(({ w: x, dayName }) => ({
      ...x,
      dayName,
      sets: by.get(x.id)?.sets ?? 0,
      prs: by.get(x.id)?.prs ?? 0,
    }));
  }, [w.data, counts.data]);
  return { list, loaded: w.updatedAt !== undefined };
}

/** Every finished set of one exercise, for its progress charts. */
export function useExerciseSets(exerciseId: string | undefined) {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ s: sets, workoutId: workouts.id, day: workouts.day, startedAt: workouts.startedAt })
      .from(sets)
      .innerJoin(we, eq(sets.workoutExerciseId, we.id))
      .innerJoin(workouts, eq(we.workoutId, workouts.id))
      .where(
        and(
          eq(we.exerciseId, exerciseId ?? ''),
          eq(workouts.status, 'done'),
          isNull(workouts.deletedAt),
          isNull(we.deletedAt),
          isNull(sets.deletedAt),
        ),
      ),
    [exerciseId],
  );
  const list = useMemo(() => (data ?? []).map(({ s, ...r }) => ({ ...s, ...r })), [data]);
  return { list, loaded: updatedAt !== undefined };
}

export function useBodyWeights() {
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(schema.bodyWeightLog)
      .where(isNull(schema.bodyWeightLog.deletedAt))
      .orderBy(desc(schema.bodyWeightLog.day), desc(schema.bodyWeightLog.createdAt)),
  );
  return { list: data ?? [], loaded: updatedAt !== undefined };
}

export function useLatestMeasurements() {
  const { data } = useLiveQuery(
    db
      .select()
      .from(schema.bodyMeasurements)
      .where(isNull(schema.bodyMeasurements.deletedAt))
      .orderBy(desc(schema.bodyMeasurements.day), desc(schema.bodyMeasurements.createdAt))
      .limit(1),
  );
  return data?.[0] ?? null;
}

/** A cardio session, whatever logged it. */
export type CardioEntry = {
  id: string;
  day: DayKey;
  type: string;
  minutes: number;
  distanceKm: number | null;
  source: 'manual';
};

/**
 * The one source of cardio sessions. Health Connect plugs in here later as a second source
 * mapped to the same `CardioEntry` (with its own `source`), so screens don't change.
 */
export function useCardio(): { list: CardioEntry[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(schema.cardioLog)
      .where(isNull(schema.cardioLog.deletedAt))
      .orderBy(desc(schema.cardioLog.day), desc(schema.cardioLog.createdAt)),
  );
  const list = useMemo(
    () =>
      (data ?? []).map((r) => ({
        id: r.id,
        day: r.day,
        type: r.type,
        minutes: r.minutes,
        distanceKm: r.distanceKm,
        source: 'manual' as const,
      })),
    [data],
  );
  return { list, loaded: updatedAt !== undefined };
}

// ─── writes ──────────────────────────────────────────────────────────────────────────────────────

export const saveExercise = (input: ExerciseInput, id?: string) => ops.saveExercise(db, input, id);
export const removeExercise = (id: string) => ops.removeExercise(db, id);
export const restoreExercise = (id: string) => ops.restoreExercise(db, id);
export const ensureDayTemplates = () => ops.ensureDayTemplates(db);
export const addTemplateExercise = (dayId: string, exerciseId: string) =>
  ops.addTemplateExercise(db, dayId, exerciseId);
export const updateTemplateExercise = (id: string, patch: ops.TemplateExercisePatch) =>
  ops.updateTemplateExercise(db, id, patch);
export const removeTemplateExercise = (id: string) => ops.removeTemplateExercise(db, id);
export const moveTemplateExercise = (id: string, dir: -1 | 1) =>
  ops.moveTemplateExercise(db, id, dir);
export const toggleSupersetWithNext = (id: string) => ops.toggleSupersetWithNext(db, id);
export const moveProgramDay = (id: string, dir: -1 | 1) => ops.moveProgramDay(db, id, dir);
export const setDeload = (programId: string, weeks: number | null) =>
  ops.setDeload(db, programId, weeks);
export const createProgram = (split: Split) => ops.createProgram(db, split, dayKey());
export const activateProgram = (id: string) => ops.activateProgram(db, id);
export const setTrainPlan = (plan: { overrides: Overrides; missedHandled: DayKey | null }) =>
  ops.setTrainPlan(db, plan);
export const advanceRotation = () => ops.advanceRotation(db, dayKey());
export const syncRotation = () => ops.syncRotation(db, dayKey());
export const startWorkout = (programDayId: string | null, prefs: ops.StartPrefs) => {
  const now = Date.now();
  return ops.startWorkout(db, { programDayId, now, day: dayKey(now), prefs });
};
export type { PlannedSet, PreviewExercise } from './ops';
export const previewWorkout = (programDayId: string, prefs: ops.StartPrefs) =>
  ops.previewWorkout(db, { programDayId, now: Date.now(), prefs });
export const updateSet = (id: string, patch: ops.SetPatch) => ops.updateSet(db, id, patch);
export const setCompleted = (id: string, done: boolean) => ops.setCompleted(db, id, done);
export const duplicateSet = (weId: string, setId?: string) => ops.duplicateSet(db, weId, setId);
export const setSetDeleted = (id: string, deleted: boolean) => ops.setSetDeleted(db, id, deleted);
export const addWarmups = (weId: string, plates: { kg: number; count: number }[]) =>
  ops.addWarmups(db, weId, plates);
export const addWorkoutExercise = (workoutId: string, exerciseId: string, prefs: ops.StartPrefs) =>
  ops.addWorkoutExercise(db, workoutId, exerciseId, prefs);
export const replaceWorkoutExercise = (weId: string, exerciseId: string, prefs: ops.StartPrefs) =>
  ops.replaceWorkoutExercise(db, weId, exerciseId, prefs);
export const moveWorkoutExercise = (weId: string, dir: -1 | 1) =>
  ops.moveWorkoutExercise(db, weId, dir);
export const setWorkoutExerciseDeleted = (weId: string, deleted: boolean) =>
  ops.setWorkoutExerciseDeleted(db, weId, deleted);
export const setExerciseNote = (weId: string, note: string) => ops.setExerciseNote(db, weId, note);
export const setWorkoutMeta = (
  id: string,
  meta: { notes?: string | null; energy?: number | null },
) => ops.setWorkoutMeta(db, id, meta);
export const finishWorkout = (id: string, overrides: Overrides) =>
  ops.finishWorkout(db, id, { now: Date.now(), today: dayKey(), overrides });
export const discardWorkout = (id: string) => ops.discardWorkout(db, id);
export const logPastWorkout = (o: {
  programDayId: string | null;
  day: DayKey;
  copyLast: boolean;
  prefs: ops.StartPrefs;
}) => ops.logPastWorkout(db, { ...o, today: dayKey() });
export const closeEdit = (id: string) => ops.closeEdit(db, id);
export const setWorkoutDeleted = (id: string, deleted: boolean) =>
  ops.setWorkoutDeleted(db, id, deleted);
export const quickLog = (weId: string, q: QuickLog) => ops.quickLog(db, weId, q);
export const saveBodyWeight = (e: { day: DayKey; weightKg: number }, id?: string) =>
  logs.saveBodyWeight(db, { ...e, today: dayKey() }, id);
export const setBodyWeightDeleted = (id: string, deleted: boolean) =>
  logs.setBodyWeightDeleted(db, id, deleted);
export const saveMeasurements = (values: logs.Measures) =>
  logs.saveMeasurements(db, { day: dayKey(), today: dayKey(), values });
export const setMeasurementDeleted = (id: string, deleted: boolean) =>
  logs.setMeasurementDeleted(db, id, deleted);
export const logCardio = (e: { type: string; minutes: number; distanceKm: number | null }) =>
  logs.logCardio(db, { ...e, day: dayKey(), today: dayKey() });
export const setCardioDeleted = (id: string, deleted: boolean) =>
  logs.setCardioDeleted(db, id, deleted);
