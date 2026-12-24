/**
 * Train writes against any synchronous Drizzle db: expo-sqlite in the app (bound in repo.ts),
 * better-sqlite3 in tests. Screens use repo.ts, never this file. Every change to a live workout is
 * written at once, so a killed app resumes exactly where it was (spec §7.2).
 */
import { and, asc, desc, eq, gt, inArray, isNull, lt, max, ne } from 'drizzle-orm';

import * as schema from '@/db/schema';
import { seedExerciseId } from '@/db/seed/exercises';
import type { SeedDb } from '@/db/seed/runner';
import {
  defaultPerSide,
  type ExerciseInput,
  exerciseProblem,
  isLowerBody,
  weightStep,
} from '@/domain/exercises';
import {
  type OverloadPrefs,
  NO_PR,
  overloadKg,
  type PrFlags,
  prefillSets,
  restAfterTick,
  restoreSets,
  warmupSets,
  workoutPrs,
} from '@/domain/lifting';
import { type Effort, effortSets } from '@/domain/effort';
import { deload } from '@/domain/progress';
import { type QuickLog, quickSets } from '@/domain/quicklog';
import { readSetting } from '@/domain/settings';
import { nextRotationIndex, type Overrides, planFor, rotationRestPassed } from '@/domain/schedule';
import { type Split, trainingDaysPerWeek } from '@/domain/split';
import { DEFAULT_REST_SEC, defaultTemplateFor } from '@/domain/templates';
import { saveSplit, setSetting } from '@/features/settings/ops';
import { type DayKey, parseDay } from '@/utils/dates';
import { newId } from '@/utils/ids';

type SyncDb = SeedDb;
type Tx = Parameters<Parameters<SyncDb['transaction']>[0]>[0];
type Db = SyncDb | Tx;

const {
  exercises,
  templates,
  templateExercises: te,
  programs,
  programDays,
  rotationState,
} = schema;
const { workouts, workoutExercises: we, sets } = schema;

// ─── exercise library ────────────────────────────────────────────────────────────────────────────

/** Creates (no id) or edits a custom exercise. Seeded ones only take a weight step and notes. */
export function saveExercise(d: SyncDb, input: ExerciseInput, id?: string): string {
  return d.transaction((tx) => {
    const existing = id ? tx.select().from(exercises).where(eq(exercises.id, id)).get() : undefined;
    if (id && !existing) throw new Error('unknown exercise');
    if (existing && !existing.isCustom) {
      tx.update(exercises)
        .set({ weightStep: input.weightStep, notes: input.notes?.trim() || null })
        .where(eq(exercises.id, existing.id))
        .run();
      return existing.id;
    }
    const others = tx
      .select({ id: exercises.id, name: exercises.name })
      .from(exercises)
      .where(eq(exercises.archived, false))
      .all()
      .filter((e) => e.id !== id)
      .map((e) => e.name);
    const problem = exerciseProblem(input, others);
    if (problem) throw new Error(`invalid exercise: ${problem}`);
    const values = {
      name: input.name.trim(),
      primaryMuscle: input.primaryMuscle,
      secondaryMuscles: input.secondaryMuscles.filter((m) => m !== input.primaryMuscle),
      equipment: input.equipment,
      type: input.type,
      weightStep: input.weightStep,
      notes: input.notes?.trim() || null,
    };
    if (existing) {
      tx.update(exercises).set(values).where(eq(exercises.id, existing.id)).run();
      return existing.id;
    }
    const newIdValue = newId();
    tx.insert(exercises)
      .values({ id: newIdValue, ...values, isCustom: true })
      .run();
    return newIdValue;
  });
}

/**
 * Removes an exercise from the library. Anything in a workout or a template is archived (spec §12:
 * history never breaks); an unused custom one is deleted; seeded ones are only ever archived.
 */
export function removeExercise(d: SyncDb, id: string): 'archived' | 'deleted' {
  return d.transaction((tx) => {
    const ex = tx.select().from(exercises).where(eq(exercises.id, id)).get();
    if (!ex) throw new Error('unknown exercise');
    const used =
      !!tx.select({ id: we.id }).from(we).where(eq(we.exerciseId, id)).get() ||
      !!tx.select({ id: te.id }).from(te).where(eq(te.exerciseId, id)).get();
    if (used || !ex.isCustom) {
      tx.update(exercises).set({ archived: true }).where(eq(exercises.id, id)).run();
      return 'archived';
    }
    tx.delete(exercises).where(eq(exercises.id, id)).run();
    return 'deleted';
  });
}

export function restoreExercise(d: SyncDb, id: string) {
  d.update(exercises).set({ archived: false }).where(eq(exercises.id, id)).run();
}

// ─── split days → templates ─────────────────────────────────────────────────────────────────────

/**
 * Every training day of every program gets a template, filled with the defaults for its name the
 * first time (spec §7.2.1). Idempotent; days that already have one are left alone.
 */
export function ensureDayTemplates(d: SyncDb) {
  d.transaction((tx) => {
    const days = tx
      .select()
      .from(programDays)
      .where(and(eq(programDays.kind, 'workout'), isNull(programDays.templateId)))
      .all();
    if (!days.length) return;
    const known = new Set(
      tx
        .select({ id: exercises.id })
        .from(exercises)
        .all()
        .map((e) => e.id),
    );
    for (const day of days) {
      const templateId = newId();
      tx.insert(templates).values({ id: templateId, name: day.name }).run();
      const items = defaultTemplateFor(day.name).filter((i) => known.has(seedExerciseId(i.slug)));
      if (items.length) {
        tx.insert(te)
          .values(
            items.map((i, n) => ({
              templateId,
              exerciseId: seedExerciseId(i.slug),
              sortOrder: n,
              targetSets: i.sets,
              repMin: i.repMin,
              repMax: i.repMax,
              restSec: i.restSec,
            })),
          )
          .run();
      }
      tx.update(programDays).set({ templateId }).where(eq(programDays.id, day.id)).run();
    }
  });
}

/** The template behind a program day, created (empty) if the day has none yet. */
function templateOfDay(tx: Db, dayId: string): string {
  const day = tx.select().from(programDays).where(eq(programDays.id, dayId)).get();
  if (!day) throw new Error('unknown day');
  if (day.templateId) return day.templateId;
  const templateId = newId();
  tx.insert(templates).values({ id: templateId, name: day.name }).run();
  tx.update(programDays).set({ templateId }).where(eq(programDays.id, dayId)).run();
  return templateId;
}

const templateRows = (tx: Db, templateId: string) =>
  tx.select().from(te).where(eq(te.templateId, templateId)).orderBy(asc(te.sortOrder)).all();

/** Appends an exercise to a split day: 3 sets of 8–12, the default rest. */
export function addTemplateExercise(d: SyncDb, dayId: string, exerciseId: string): string {
  return d.transaction((tx) => {
    const templateId = templateOfDay(tx, dayId);
    const last = tx
      .select({ n: max(te.sortOrder) })
      .from(te)
      .where(eq(te.templateId, templateId))
      .get();
    const id = newId();
    tx.insert(te)
      .values({
        id,
        templateId,
        exerciseId,
        sortOrder: (last?.n ?? -1) + 1,
        targetSets: 3,
        repMin: 8,
        repMax: 12,
        restSec: DEFAULT_REST_SEC,
      })
      .run();
    return id;
  });
}

export type TemplateExercisePatch = Partial<{
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  restSec: number | null;
  notes: string | null;
}>;

export function updateTemplateExercise(d: SyncDb, id: string, patch: TemplateExercisePatch) {
  const row = d.select().from(te).where(eq(te.id, id)).get();
  if (!row) throw new Error('unknown template exercise');
  const next = { ...row, ...patch };
  if (next.targetSets < 1 || next.targetSets > 20) throw new Error('sets out of range');
  if (next.repMin !== null && next.repMax !== null && next.repMin > next.repMax) {
    throw new Error('rep range upside down');
  }
  const notes = patch.notes === undefined ? undefined : patch.notes?.trim() || null;
  d.update(te)
    .set({ ...patch, ...(notes !== undefined && { notes }) })
    .where(eq(te.id, id))
    .run();
}

/** Renumbers superset groups so a group of one dissolves. */
function tidyGroups(tx: Db, templateId: string) {
  const rows = templateRows(tx, templateId);
  const counts = new Map<number, number>();
  for (const r of rows) {
    if (r.supersetGroup !== null)
      counts.set(r.supersetGroup, (counts.get(r.supersetGroup) ?? 0) + 1);
  }
  for (const r of rows) {
    if (r.supersetGroup !== null && (counts.get(r.supersetGroup) ?? 0) < 2) {
      tx.update(te).set({ supersetGroup: null }).where(eq(te.id, r.id)).run();
    }
  }
}

export function removeTemplateExercise(d: SyncDb, id: string) {
  d.transaction((tx) => {
    const row = tx.select().from(te).where(eq(te.id, id)).get();
    if (!row) return;
    tx.delete(te).where(eq(te.id, id)).run();
    tidyGroups(tx, row.templateId);
  });
}

/** Swaps an exercise with its neighbour; a superset moves apart only by unlinking first. */
export function moveTemplateExercise(d: SyncDb, id: string, dir: -1 | 1) {
  d.transaction((tx) => {
    const row = tx.select().from(te).where(eq(te.id, id)).get();
    if (!row) return;
    const rows = templateRows(tx, row.templateId);
    const i = rows.findIndex((r) => r.id === id);
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    // write positions densely so equal sort orders from older data can't stall the move
    const order = rows.map((r) => r.id);
    [order[i], order[j]] = [order[j], order[i]];
    order.forEach((rid, n) => tx.update(te).set({ sortOrder: n }).where(eq(te.id, rid)).run());
  });
}

export const MAX_SUPERSET = 3;

/**
 * Links an exercise with the one after it into a superset (2–3 exercises), or unlinks them if
 * they already share one. Linked exercises alternate during logging and share one rest timer.
 */
export function toggleSupersetWithNext(d: SyncDb, id: string) {
  d.transaction((tx) => {
    const row = tx.select().from(te).where(eq(te.id, id)).get();
    if (!row) return;
    const rows = templateRows(tx, row.templateId);
    const i = rows.findIndex((r) => r.id === id);
    const next = rows[i + 1];
    if (!next) return;
    if (row.supersetGroup !== null && next.supersetGroup === row.supersetGroup) {
      // break the link here: the part from `next` on becomes its own group (a lone one dissolves)
      const fresh = Math.max(0, ...rows.map((r) => r.supersetGroup ?? 0)) + 1;
      for (const r of rows.slice(i + 1)) {
        if (r.supersetGroup === row.supersetGroup) {
          tx.update(te).set({ supersetGroup: fresh }).where(eq(te.id, r.id)).run();
        }
      }
    } else {
      const group =
        row.supersetGroup ??
        next.supersetGroup ??
        Math.max(0, ...rows.map((r) => r.supersetGroup ?? 0)) + 1;
      const size = rows.filter(
        (r) => r.supersetGroup === group || r.id === row.id || r.id === next.id,
      ).length;
      if (size > MAX_SUPERSET) throw new Error('superset too big');
      // `next` may carry its own group: merge it into this one
      const merge = next.supersetGroup;
      for (const r of rows) {
        if (r.id === row.id || r.id === next.id || (merge !== null && r.supersetGroup === merge)) {
          tx.update(te).set({ supersetGroup: group }).where(eq(te.id, r.id)).run();
        }
      }
    }
    tidyGroups(tx, row.templateId);
  });
}

/**
 * Moves a split day up or down. Fixed weekdays: the two days trade weekdays (Tuesday's session
 * becomes Monday's). Rotation: they trade places in the cycle, and "next session" keeps pointing at
 * the same day.
 */
export function moveProgramDay(d: SyncDb, dayId: string, dir: -1 | 1) {
  d.transaction((tx) => {
    const day = tx.select().from(programDays).where(eq(programDays.id, dayId)).get();
    if (!day) return;
    const program = tx.select().from(programs).where(eq(programs.id, day.programId)).get();
    if (!program) return;
    const fixed = program.mode === 'fixed_weekdays';
    const days = tx
      .select()
      .from(programDays)
      .where(eq(programDays.programId, day.programId))
      .orderBy(fixed ? asc(programDays.weekday) : asc(programDays.sortOrder))
      .all();
    const i = days.findIndex((x) => x.id === dayId);
    const j = i + dir;
    if (j < 0 || j >= days.length) return;
    const a = days[i];
    const b = days[j];
    if (fixed) {
      tx.update(programDays).set({ weekday: b.weekday }).where(eq(programDays.id, a.id)).run();
      tx.update(programDays).set({ weekday: a.weekday }).where(eq(programDays.id, b.id)).run();
      return;
    }
    const order = days.map((x) => x.id);
    [order[i], order[j]] = [order[j], order[i]];
    order.forEach((id, n) =>
      tx.update(programDays).set({ sortOrder: n }).where(eq(programDays.id, id)).run(),
    );
    const state = tx
      .select()
      .from(rotationState)
      .where(eq(rotationState.programId, program.id))
      .get();
    // a stored pointer can be past the end after days were removed: compare it as it is read
    const at = state ? state.currentDayOrder % days.length : -1;
    if (state && (at === i || at === j)) {
      tx.update(rotationState)
        .set({ currentDayOrder: at === i ? j : i })
        .where(eq(rotationState.programId, program.id))
        .run();
    }
  });
}

/** Deload week every N weeks (null = never). The −10 % suggestion itself comes later. */
export function setDeload(d: SyncDb, programId: string, everyWeeks: number | null) {
  if (everyWeeks !== null && (everyWeeks < 2 || everyWeeks > 16)) throw new Error('deload range');
  d.update(programs).set({ deloadEveryWeeks: everyWeeks }).where(eq(programs.id, programId)).run();
}

// ─── programs ────────────────────────────────────────────────────────────────────────────────────

/** A new program becomes the active one; the old one, its days and its workouts stay. */
export function createProgram(d: SyncDb, split: Split, today: DayKey): string {
  return d.transaction((tx) => {
    tx.update(programs).set({ isActive: false }).where(eq(programs.isActive, true)).run();
    return saveSplit(tx, split, today);
  });
}

/** Switches the active program. History is untouched: workouts point at days, not at "active". */
export function activateProgram(d: SyncDb, programId: string) {
  d.transaction((tx) => {
    const p = tx.select().from(programs).where(eq(programs.id, programId)).get();
    if (!p) throw new Error('unknown program');
    tx.update(programs).set({ isActive: false }).where(ne(programs.id, programId)).run();
    tx.update(programs).set({ isActive: true }).where(eq(programs.id, programId)).run();
    const days = tx.select().from(programDays).where(eq(programDays.programId, programId)).all();
    const perWeek = trainingDaysPerWeek({
      name: p.name,
      mode: p.mode,
      days: days.map((x) => ({ name: x.name, kind: x.kind, weekday: x.weekday })),
    });
    tx.insert(schema.profile)
      .values({ id: 1, split: p.name, trainingDaysPerWeek: perWeek })
      .onConflictDoUpdate({
        target: schema.profile.id,
        set: { split: p.name, trainingDaysPerWeek: perWeek, updatedAt: Date.now() },
      })
      .run();
  });
}

// ─── today's plan ────────────────────────────────────────────────────────────────────────────────

export function setTrainPlan(
  d: SyncDb,
  plan: { overrides: Overrides; missedHandled: DayKey | null },
) {
  setSetting(d, 'trainPlan', plan);
}

function activeRotation(tx: Db) {
  const p = tx
    .select()
    .from(programs)
    .where(and(eq(programs.isActive, true), eq(programs.mode, 'rotation')))
    .get();
  if (!p) return null;
  const days = tx
    .select()
    .from(programDays)
    .where(eq(programDays.programId, p.id))
    .orderBy(asc(programDays.sortOrder))
    .all();
  const state = tx.select().from(rotationState).where(eq(rotationState.programId, p.id)).get();
  return {
    program: p,
    days,
    index: (state?.currentDayOrder ?? 0) % Math.max(1, days.length),
    state,
  };
}

function setRotationIndex(tx: Db, programId: string, index: number, today: DayKey) {
  tx.insert(rotationState)
    .values({ programId, currentDayOrder: index, updatedDay: today })
    .onConflictDoUpdate({
      target: rotationState.programId,
      set: { currentDayOrder: index, updatedDay: today, updatedAt: Date.now() },
    })
    .run();
}

/** Skip: a rotation moves on to the next session. */
export function advanceRotation(d: SyncDb, today: DayKey) {
  d.transaction((tx) => {
    const r = activeRotation(tx);
    if (r) setRotationIndex(tx, r.program.id, nextRotationIndex(r.index, r.days.length), today);
  });
}

/** On opening Train: a rotation's rest day passes by itself (see rotationRestPassed). */
export function syncRotation(d: SyncDb, today: DayKey) {
  d.transaction((tx) => {
    const r = activeRotation(tx);
    if (!r || !r.days.length) return;
    if (!r.state?.updatedDay) return setRotationIndex(tx, r.program.id, r.index, today);
    if (r.days[r.index]?.kind === 'rest' && rotationRestPassed(r.state.updatedDay, today)) {
      setRotationIndex(tx, r.program.id, nextRotationIndex(r.index, r.days.length), today);
    }
  });
}

// ─── workouts ────────────────────────────────────────────────────────────────────────────────────

type ExerciseRow = typeof exercises.$inferSelect;
type SetRow = typeof sets.$inferSelect;

const liveSets = (tx: Db, weId: string) =>
  tx
    .select()
    .from(sets)
    .where(and(eq(sets.workoutExerciseId, weId), isNull(sets.deletedAt)))
    .orderBy(asc(sets.sortOrder))
    .all();

/** How far back to look for sets that the last sessions left out. */
const LOOK_BACK = 6;

/** Completed sets of the latest finished sessions with this exercise, newest first. */
function lastSessions(tx: Db, exerciseId: string, before: number): SetRow[][] {
  return tx
    .select({ weId: we.id })
    .from(we)
    .innerJoin(workouts, eq(we.workoutId, workouts.id))
    .where(
      and(
        eq(we.exerciseId, exerciseId),
        isNull(we.deletedAt),
        eq(workouts.status, 'done'),
        isNull(workouts.deletedAt),
        lt(workouts.startedAt, before),
      ),
    )
    .orderBy(desc(workouts.startedAt), desc(we.sortOrder))
    .limit(LOOK_BACK)
    .all()
    .map((x) => liveSets(tx, x.weId).filter((s) => s.completed));
}

/**
 * `deload`: this is a deload week, so prefills take −10 % and a third fewer sets.
 * `effort`: a light day has fewer sets and no overload step, a hard one an extra set; it is
 * ignored in a deload week, which already sets the pace.
 */
export type StartPrefs = { overload: OverloadPrefs; deload?: boolean; effort?: Effort };

export type PlannedSet = ReturnType<typeof prefillSets>[number];

/** The sets an exercise starts with: last time's (with the overload hint) or fresh rows. */
function plannedSets(
  tx: Db,
  ex: ExerciseRow,
  target: {
    sets: number;
    repMin: number | null;
    repMax: number | null;
    /** `sets` is already what is left to do, so deload and effort don't change it again */
    exact?: boolean;
  },
  prefs: StartPrefs,
  before: number,
): PlannedSet[] {
  const sessions = lastSessions(tx, ex.id, before);
  const last = sessions[0] ?? [];
  const perSide = last.find((s) => s.setType !== 'warmup')?.perSide ?? defaultPerSide(ex.equipment);
  const addKg =
    ex.type === 'weight_reps'
      ? overloadKg(last, target.repMax, {
          lower: isLowerBody(ex.primaryMuscle),
          prefs: prefs.overload,
          perSide,
          step: weightStep(ex),
        })
      : null;
  const effort = prefs.effort ?? 'normal';
  const count = target.exact
    ? target.sets
    : prefs.deload
      ? deload(null, target.sets, weightStep(ex)).sets
      : effortSets(target.sets, effort);
  return prefillSets(restoreSets(sessions, count), count, {
    repMin: target.repMin,
    repMax: target.repMax,
    addKg: prefs.deload || effort === 'light' ? null : addKg,
    perSide,
  })
    .slice(0, count)
    .map((r) =>
      prefs.deload && r.weightKg !== null
        ? { ...r, weightKg: deload(r.weightKg, 1, weightStep(ex)).weightKg }
        : r,
    );
}

/** Writes an exercise's starting sets into a workout. */
function seedSets(
  tx: Db,
  weId: string,
  ex: ExerciseRow,
  target: Parameters<typeof plannedSets>[2],
  prefs: StartPrefs,
  before: number,
) {
  tx.insert(sets)
    .values(
      plannedSets(tx, ex, target, prefs, before).map((r, n) => ({
        ...r,
        workoutExerciseId: weId,
        sortOrder: n,
        setType: 'normal' as const,
      })),
    )
    .run();
}

/** The workout in progress, if any. */
export const activeWorkoutId = (tx: Db) =>
  tx
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.status, 'in_progress'), isNull(workouts.deletedAt)))
    .orderBy(desc(workouts.startedAt))
    .get()?.id ?? null;

/**
 * Starts a workout for a split day (or an empty one) on the day it starts (spec §12: 23:50 stays
 * on that day). Only one runs at a time: if one is in progress, that one is returned.
 */
export function startWorkout(
  d: SyncDb,
  o: { programDayId: string | null; now: number; day: DayKey; prefs: StartPrefs },
): string {
  return d.transaction((tx) => {
    const running = activeWorkoutId(tx);
    if (running) return running;
    const day = o.programDayId
      ? tx.select().from(programDays).where(eq(programDays.id, o.programDayId)).get()
      : undefined;
    const workoutId = newId();
    tx.insert(workouts)
      .values({
        id: workoutId,
        day: o.day,
        programDayId: day?.id ?? null,
        templateId: day?.templateId ?? null,
        startedAt: o.now,
      })
      .run();
    if (day?.templateId) fillFromTemplate(tx, workoutId, day.templateId, o.prefs, o.now);
    // for exercises added or swapped in while it runs
    setSetting(tx, 'workoutEffort', o.prefs.effort ?? 'normal');
    return workoutId;
  });
}

/** The running workout's effort; a past one being edited has none. */
function effortOf(tx: Db, w: { status: string }): Effort {
  if (w.status !== 'in_progress') return 'normal';
  const row = tx
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, 'workoutEffort'))
    .get();
  return row ? readSetting('workoutEffort', row.value) : 'normal';
}

const templateItems = (tx: Db, templateId: string) =>
  tx
    .select({ item: te, exercise: exercises })
    .from(te)
    .innerJoin(exercises, eq(te.exerciseId, exercises.id))
    .where(eq(te.templateId, templateId))
    .orderBy(asc(te.sortOrder))
    .all();

export type PreviewExercise = {
  exerciseId: string;
  name: string;
  type: string;
  supersetGroup: number | null;
  restSec: number | null;
  sets: PlannedSet[];
};

/** What `startWorkout` would put in the workout for this split day, without writing anything. */
export function previewWorkout(
  d: SyncDb,
  o: { programDayId: string; now: number; prefs: StartPrefs },
): PreviewExercise[] {
  const day = d.select().from(programDays).where(eq(programDays.id, o.programDayId)).get();
  if (!day?.templateId) return [];
  return templateItems(d, day.templateId).map(({ item, exercise }) => ({
    exerciseId: exercise.id,
    name: exercise.name,
    type: exercise.type,
    supersetGroup: item.supersetGroup,
    restSec: item.restSec,
    sets: plannedSets(
      d,
      exercise,
      { sets: item.targetSets, repMin: item.repMin, repMax: item.repMax },
      o.prefs,
      o.now,
    ),
  }));
}

/** The split day's exercises, each with sets prefilled from its last session before `before`. */
function fillFromTemplate(
  tx: Db,
  workoutId: string,
  templateId: string,
  prefs: StartPrefs,
  before: number,
) {
  {
    {
      const items = templateItems(tx, templateId);
      items.forEach(({ item, exercise }, n) => {
        const weId = newId();
        tx.insert(we)
          .values({
            id: weId,
            workoutId,
            exerciseId: exercise.id,
            sortOrder: n,
            supersetGroup: item.supersetGroup,
            note: item.notes,
          })
          .run();
        seedSets(
          tx,
          weId,
          exercise,
          { sets: item.targetSets, repMin: item.repMin, repMax: item.repMax },
          prefs,
          before,
        );
      });
    }
  }
}

const workoutOf = (tx: Db, weId: string) => {
  const row = tx
    .select({ we, workout: workouts, exercise: exercises })
    .from(we)
    .innerJoin(workouts, eq(we.workoutId, workouts.id))
    .innerJoin(exercises, eq(we.exerciseId, exercises.id))
    .where(eq(we.id, weId))
    .get();
  if (!row) throw new Error('unknown workout exercise');
  return row;
};

const liveExercises = (tx: Db, workoutId: string) =>
  tx
    .select()
    .from(we)
    .where(and(eq(we.workoutId, workoutId), isNull(we.deletedAt)))
    .orderBy(asc(we.sortOrder))
    .all();

/** The template's targets for an exercise in this workout (rest, rep range), if it came from one. */
function targetsFor(tx: Db, templateId: string | null, exerciseId: string) {
  if (!templateId) return null;
  return (
    tx
      .select()
      .from(te)
      .where(and(eq(te.templateId, templateId), eq(te.exerciseId, exerciseId)))
      .get() ?? null
  );
}

/**
 * Re-judges one exercise in a workout and in every later workout with it: an edit to history can
 * make or break a record that came after (spec §7.2: PRs stay true when the past changes).
 * Returns this workout's flags by set id.
 */
function recomputePrs(tx: Db, workoutId: string, exerciseId: string): Map<string, PrFlags> {
  const flags = judgePrs(tx, workoutId, exerciseId);
  const w = tx.select().from(workouts).where(eq(workouts.id, workoutId)).get();
  if (!w) return flags;
  const later = tx
    .selectDistinct({ id: workouts.id })
    .from(workouts)
    .innerJoin(we, eq(we.workoutId, workouts.id))
    .where(
      and(
        eq(we.exerciseId, exerciseId),
        isNull(workouts.deletedAt),
        gt(workouts.startedAt, w.startedAt),
      ),
    )
    .all();
  for (const x of later) judgePrs(tx, x.id, exerciseId);
  return flags;
}

/**
 * Re-judges every set of one exercise in a workout against the finished workouts that started
 * before it, and stores the PR flags. Returns the flags by set id.
 */
function judgePrs(tx: Db, workoutId: string, exerciseId: string): Map<string, PrFlags> {
  const w = tx.select().from(workouts).where(eq(workouts.id, workoutId)).get();
  const ex = tx.select().from(exercises).where(eq(exercises.id, exerciseId)).get();
  if (!w || !ex) return new Map();
  const history = tx
    .select({ s: sets })
    .from(sets)
    .innerJoin(we, eq(sets.workoutExerciseId, we.id))
    .innerJoin(workouts, eq(we.workoutId, workouts.id))
    .where(
      and(
        eq(we.exerciseId, exerciseId),
        isNull(sets.deletedAt),
        isNull(we.deletedAt),
        isNull(workouts.deletedAt),
        eq(workouts.status, 'done'),
        lt(workouts.startedAt, w.startedAt),
      ),
    )
    .all()
    .map((r) => r.s);
  const mine = liveExercises(tx, workoutId)
    .filter((x) => x.exerciseId === exerciseId)
    .flatMap((x) => liveSets(tx, x.id));
  const flags = workoutPrs(mine, history, ex.type);
  for (const s of mine) {
    const f = flags.get(s.id) ?? NO_PR;
    if (f.weight !== s.isPrWeight || f.e1rm !== s.isPrE1rm || f.reps !== s.isPrReps) {
      tx.update(sets)
        .set({ isPrWeight: f.weight, isPrE1rm: f.e1rm, isPrReps: f.reps })
        .where(eq(sets.id, s.id))
        .run();
    }
  }
  return flags;
}

export type SetPatch = Partial<
  Pick<
    SetRow,
    | 'weightKg'
    | 'reps'
    | 'rpe'
    | 'setType'
    | 'perSide'
    | 'addedOrAssistKg'
    | 'durationSec'
    | 'distanceM'
  >
>;

function checkPatch(p: SetPatch) {
  const bad = (v: number | null | undefined, lo: number, hi: number) =>
    v !== undefined && v !== null && !(v >= lo && v <= hi);
  if (bad(p.weightKg, 0, 1000) || bad(p.reps, 0, 1000) || bad(p.durationSec, 0, 86400)) {
    throw new Error('set value out of range');
  }
  if (bad(p.rpe, 6, 10) || bad(p.addedOrAssistKg, -300, 300) || bad(p.distanceM, 0, 1e6)) {
    throw new Error('set value out of range');
  }
}

export function updateSet(d: SyncDb, setId: string, patch: SetPatch) {
  checkPatch(patch);
  d.transaction((tx) => {
    const s = tx.select().from(sets).where(eq(sets.id, setId)).get();
    if (!s) throw new Error('unknown set');
    tx.update(sets).set(patch).where(eq(sets.id, setId)).run();
    const { workout, exercise } = workoutOf(tx, s.workoutExerciseId);
    if (s.completed) recomputePrs(tx, workout.id, exercise.id);
  });
}

export type TickResult = { pr: PrFlags; restSec: number | null };

/**
 * Ticks (or unticks) a set. Returns its records and how long to rest: the template's rest, the
 * default if none, or null mid-superset (the next exercise of the round comes first). Working sets
 * after it that have no weight yet (a first time) take this one's.
 */
export function setCompleted(d: SyncDb, setId: string, completed: boolean): TickResult {
  return d.transaction((tx) => {
    const s = tx.select().from(sets).where(eq(sets.id, setId)).get();
    if (!s) throw new Error('unknown set');
    tx.update(sets).set({ completed }).where(eq(sets.id, setId)).run();
    const { we: row, workout, exercise } = workoutOf(tx, s.workoutExerciseId);
    const flags = recomputePrs(tx, workout.id, exercise.id);
    if (!completed) return { pr: NO_PR, restSec: null };
    if (exercise.type === 'weight_reps' && s.weightKg != null && s.setType !== 'warmup') {
      for (const y of liveSets(tx, row.id)) {
        if (y.sortOrder <= s.sortOrder || y.completed) continue;
        if (y.weightKg != null || y.setType === 'warmup') continue;
        tx.update(sets).set({ weightKg: s.weightKg }).where(eq(sets.id, y.id)).run();
      }
    }
    let rest = true;
    // warm-ups come before the rounds: each has its own rest
    if (row.supersetGroup !== null && s.setType !== 'warmup') {
      const working = (weId: string) => liveSets(tx, weId).filter((y) => y.setType !== 'warmup');
      const group = liveExercises(tx, workout.id)
        .filter((x) => x.supersetGroup === row.supersetGroup)
        .map((x) => ({ id: x.id, rounds: working(x.id).map((y) => y.completed) }));
      const round = working(row.id).findIndex((y) => y.id === setId);
      rest = restAfterTick(group, row.id, round);
    }
    const target = targetsFor(tx, workout.templateId, exercise.id);
    return {
      pr: flags.get(setId) ?? NO_PR,
      restSec: rest ? (target?.restSec ?? DEFAULT_REST_SEC) : null,
    };
  });
}

function shiftSets(tx: Db, weId: string, from: number, by: number) {
  for (const s of liveSets(tx, weId)) {
    if (s.sortOrder >= from) {
      tx.update(sets)
        .set({ sortOrder: s.sortOrder + by })
        .where(eq(sets.id, s.id))
        .run();
    }
  }
}

/** Copies a set (values and type, not ticked) right after it; with no set id, after the last set. */
export function duplicateSet(d: SyncDb, weId: string, setId?: string): string {
  return d.transaction((tx) => {
    const list = liveSets(tx, weId);
    const src = setId ? list.find((s) => s.id === setId) : list[list.length - 1];
    const id = newId();
    if (!src) {
      const { exercise } = workoutOf(tx, weId);
      tx.insert(sets)
        .values({
          id,
          workoutExerciseId: weId,
          sortOrder: 0,
          perSide: defaultPerSide(exercise.equipment),
        })
        .run();
      return id;
    }
    shiftSets(tx, weId, src.sortOrder + 1, 1);
    tx.insert(sets)
      .values({
        id,
        workoutExerciseId: weId,
        sortOrder: src.sortOrder + 1,
        setType: src.setType,
        weightKg: src.weightKg,
        perSide: src.perSide,
        addedOrAssistKg: src.addedOrAssistKg,
        reps: src.reps,
        durationSec: src.durationSec,
        distanceM: src.distanceM,
      })
      .run();
    return id;
  });
}

/** Soft delete, so Undo can put it back. */
/** Stops the set stopwatch, if it runs (on one of `setIds`, when given), so none is left dangling. */
function clearSetTimer(d: SyncDb, setIds?: string[]) {
  const row = d.select().from(schema.settings).where(eq(schema.settings.key, 'setTimer')).get();
  const t = row ? readSetting('setTimer', row.value) : null;
  if (t && (!setIds || setIds.includes(t.setId))) setSetting(d, 'setTimer', null);
}

export function setSetDeleted(d: SyncDb, setId: string, deleted: boolean) {
  if (deleted) clearSetTimer(d, [setId]);
  d.transaction((tx) => {
    const s = tx.select().from(sets).where(eq(sets.id, setId)).get();
    if (!s) return;
    tx.update(sets)
      .set({ deletedAt: deleted ? Date.now() : null })
      .where(eq(sets.id, setId))
      .run();
    const { workout, exercise } = workoutOf(tx, s.workoutExerciseId);
    recomputePrs(tx, workout.id, exercise.id);
  });
}

/**
 * Warm-up ramp before the working sets (spec: for the first heavy compound), from the first
 * working set's weight. Barbell weights round to what the gym's plates can load.
 */
export function addWarmups(
  d: SyncDb,
  weId: string,
  plates: { kg: number; count: number }[],
): number {
  return d.transaction((tx) => {
    const { exercise } = workoutOf(tx, weId);
    const list = liveSets(tx, weId);
    if (list.some((s) => s.setType === 'warmup')) return 0;
    const working = list.find((s) => s.setType !== 'warmup' && (s.weightKg ?? 0) > 0);
    if (!working?.weightKg) return 0;
    // per-side lifts ramp the per-hand weight, so each step stays a loadable dumbbell
    const ramp = warmupSets(working.weightKg, {
      barbell: exercise.equipment === 'barbell' && !working.perSide,
      plates,
      step: weightStep(exercise),
    });
    if (!ramp.length) return 0;
    shiftSets(tx, weId, 0, ramp.length);
    tx.insert(sets)
      .values(
        ramp.map((r, n) => ({
          workoutExerciseId: weId,
          sortOrder: n,
          setType: 'warmup' as const,
          weightKg: r.weightKg,
          perSide: working.perSide,
          reps: r.reps,
        })),
      )
      .run();
    return ramp.length;
  });
}

/** Adds an exercise at the end of a workout with 3 sets (last time's, or blank). */
export function addWorkoutExercise(
  d: SyncDb,
  workoutId: string,
  exerciseId: string,
  prefs: StartPrefs,
): string {
  return d.transaction((tx) => {
    const w = tx.select().from(workouts).where(eq(workouts.id, workoutId)).get();
    const ex = tx.select().from(exercises).where(eq(exercises.id, exerciseId)).get();
    if (!w || !ex) throw new Error('unknown workout or exercise');
    const list = liveExercises(tx, workoutId);
    const weId = newId();
    tx.insert(we)
      .values({
        id: weId,
        workoutId,
        exerciseId,
        sortOrder: (list[list.length - 1]?.sortOrder ?? -1) + 1,
      })
      .run();
    seedSets(
      tx,
      weId,
      ex,
      { sets: 3, repMin: null, repMax: null },
      { effort: effortOf(tx, w), ...prefs },
      w.startedAt,
    );
    return weId;
  });
}

/**
 * Replaces an exercise (machine taken → dumbbell variant). Sets already done stay with the old
 * exercise; the ones not done move to the new one, which starts right after it.
 */
export function replaceWorkoutExercise(
  d: SyncDb,
  weId: string,
  exerciseId: string,
  prefs: StartPrefs,
): string {
  return d.transaction((tx) => {
    const { we: row, workout } = workoutOf(tx, weId);
    const ex = tx.select().from(exercises).where(eq(exercises.id, exerciseId)).get();
    if (!ex) throw new Error('unknown exercise');
    const list = liveSets(tx, weId);
    const left = list.filter((s) => !s.completed);
    const count = Math.max(1, left.filter((s) => s.setType !== 'warmup').length);
    let target = weId;
    if (list.some((s) => s.completed)) {
      // make room right after the old exercise
      for (const x of liveExercises(tx, workout.id)) {
        if (x.sortOrder > row.sortOrder) {
          tx.update(we)
            .set({ sortOrder: x.sortOrder + 1 })
            .where(eq(we.id, x.id))
            .run();
        }
      }
      target = newId();
      tx.insert(we)
        .values({
          id: target,
          workoutId: workout.id,
          exerciseId,
          sortOrder: row.sortOrder + 1,
          supersetGroup: row.supersetGroup,
        })
        .run();
    } else {
      tx.update(we).set({ exerciseId, note: null }).where(eq(we.id, weId)).run();
    }
    if (left.length)
      tx.delete(sets)
        .where(
          inArray(
            sets.id,
            left.map((s) => s.id),
          ),
        )
        .run();
    const t = targetsFor(tx, workout.templateId, row.exerciseId);
    seedSets(
      tx,
      target,
      ex,
      { sets: count, repMin: t?.repMin ?? null, repMax: t?.repMax ?? null, exact: true },
      { effort: effortOf(tx, workout), ...prefs },
      workout.startedAt,
    );
    return target;
  });
}

export function moveWorkoutExercise(d: SyncDb, weId: string, dir: -1 | 1) {
  d.transaction((tx) => {
    const { workout } = workoutOf(tx, weId);
    const list = liveExercises(tx, workout.id);
    const i = list.findIndex((x) => x.id === weId);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const order = list.map((x) => x.id);
    [order[i], order[j]] = [order[j], order[i]];
    order.forEach((id, n) => tx.update(we).set({ sortOrder: n }).where(eq(we.id, id)).run());
  });
}

/** Soft delete (Undo puts it back with its sets). */
export function setWorkoutExerciseDeleted(d: SyncDb, weId: string, deleted: boolean) {
  d.transaction((tx) => {
    tx.update(we)
      .set({ deletedAt: deleted ? Date.now() : null })
      .where(eq(we.id, weId))
      .run();
    const { workout, exercise } = workoutOf(tx, weId);
    recomputePrs(tx, workout.id, exercise.id);
  });
}

export function setExerciseNote(d: SyncDb, weId: string, note: string) {
  d.update(we)
    .set({ note: note.trim() || null })
    .where(eq(we.id, weId))
    .run();
}

export function setWorkoutMeta(
  d: SyncDb,
  workoutId: string,
  meta: { notes?: string | null; energy?: number | null },
) {
  if (
    meta.energy != null &&
    !(Number.isInteger(meta.energy) && meta.energy >= 1 && meta.energy <= 5)
  ) {
    throw new Error('energy is 1 to 5');
  }
  d.update(workouts)
    .set({
      ...(meta.notes !== undefined && { notes: meta.notes?.trim() || null }),
      ...(meta.energy !== undefined && { energy: meta.energy }),
    })
    .where(eq(workouts.id, workoutId))
    .run();
}

/** ms after the last set: by then nobody still trains, it was only never finished */
const FORGOTTEN = 2 * 3600000;

/**
 * Finishes a workout: unticked sets are dropped, exercises with nothing done are dropped, records
 * are re-judged, and a rotation moves on if this was today's planned session. With nothing ticked
 * at all it is discarded instead (an empty session must not count as trained): returns false.
 * One finished hours late ended with its last set.
 */
export function finishWorkout(
  d: SyncDb,
  workoutId: string,
  o: { now: number; today: DayKey; overrides: Overrides },
): boolean {
  clearSetTimer(d);
  return d.transaction((tx) => {
    const w = tx.select().from(workouts).where(eq(workouts.id, workoutId)).get();
    if (!w || w.status === 'done') return false;
    const list = liveExercises(tx, workoutId);
    if (!list.some((x) => liveSets(tx, x.id).some((s) => s.completed))) {
      tx.delete(workouts).where(eq(workouts.id, workoutId)).run();
      return false;
    }
    let last = 0;
    for (const x of list) {
      const all = liveSets(tx, x.id);
      for (const s of all) if (s.completed) last = Math.max(last, s.updatedAt);
      const open = all.filter((s) => !s.completed).map((s) => s.id);
      if (open.length) tx.delete(sets).where(inArray(sets.id, open)).run();
      if (open.length === all.length) tx.delete(we).where(eq(we.id, x.id)).run();
    }
    const end = o.now - last > FORGOTTEN ? last : o.now;
    tx.update(workouts)
      .set({ status: 'done', endedAt: Math.max(end, w.startedAt) })
      .where(eq(workouts.id, workoutId))
      .run();
    for (const exId of new Set(list.map((x) => x.exerciseId))) recomputePrs(tx, workoutId, exId);

    const r = activeRotation(tx);
    if (r && w.programDayId && r.days.length) {
      const plan = planFor(
        {
          mode: 'rotation',
          rotationIndex: r.index,
          days: r.days.map((x) => ({ ...x })),
        },
        o.overrides,
        w.day,
        w.day,
      );
      // logged today's session (or the one swapped in): the cycle moves past it
      if (plan.kind === 'day' && plan.day.id === w.programDayId) {
        const at = r.days.findIndex((x) => x.id === w.programDayId);
        setRotationIndex(tx, r.program.id, nextRotationIndex(at, r.days.length), o.today);
      }
    }
    return true;
  });
}

/** Throws a workout away (nothing kept). */
export function discardWorkout(d: SyncDb, workoutId: string) {
  clearSetTimer(d);
  d.delete(workouts).where(eq(workouts.id, workoutId)).run();
}

// ─── past workouts ───────────────────────────────────────────────────────────────────────────────

/** A past session is placed at 18:00 of its day, so it sorts among that day's real ones. */
const PAST_HOUR = 18;

/**
 * Logs a finished session after the fact for an earlier day (never today or later: today's is
 * started live). Starts from the split day's template prefilled from the sessions before it, or
 * with `copyLast`, from the last session of the same split day with its sets as they were.
 * Returns the workout id, opened for editing; `closeEdit` tidies it when the editor closes.
 */
export function logPastWorkout(
  d: SyncDb,
  o: {
    programDayId: string | null;
    day: DayKey;
    today: DayKey;
    copyLast: boolean;
    prefs: StartPrefs;
  },
): string {
  if (o.day >= o.today) throw new Error('past workouts are for earlier days');
  return d.transaction((tx) => {
    // a second log on the same day goes a minute after the latest, so history order stays strict
    const latest = tx
      .select({ at: max(workouts.startedAt) })
      .from(workouts)
      .where(and(eq(workouts.day, o.day), isNull(workouts.deletedAt)))
      .get()?.at;
    const startedAt = Math.max(
      parseDay(o.day).getTime() + PAST_HOUR * 3600_000,
      latest != null ? latest + 60_000 : 0,
    );
    const day = o.programDayId
      ? tx.select().from(programDays).where(eq(programDays.id, o.programDayId)).get()
      : undefined;
    const workoutId = newId();
    tx.insert(workouts)
      .values({
        id: workoutId,
        day: o.day,
        programDayId: day?.id ?? null,
        templateId: day?.templateId ?? null,
        startedAt,
        endedAt: startedAt,
        status: 'done',
      })
      .run();
    const source =
      o.copyLast && day
        ? tx
            .select()
            .from(workouts)
            .where(
              and(
                eq(workouts.programDayId, day.id),
                eq(workouts.status, 'done'),
                isNull(workouts.deletedAt),
                lt(workouts.startedAt, startedAt),
              ),
            )
            .orderBy(desc(workouts.startedAt))
            .get()
        : undefined;
    if (source) copySession(tx, source.id, workoutId);
    else if (day?.templateId) fillFromTemplate(tx, workoutId, day.templateId, o.prefs, startedAt);
    return workoutId;
  });
}

/** Copies a session's exercises and completed sets (ticked, PR flags re-judged) into another. */
function copySession(tx: Db, fromId: string, toId: string) {
  const exIds = new Set<string>();
  for (const x of liveExercises(tx, fromId)) {
    const done = liveSets(tx, x.id).filter((s) => s.completed);
    if (!done.length) continue;
    const weId = newId();
    tx.insert(we)
      .values({
        id: weId,
        workoutId: toId,
        exerciseId: x.exerciseId,
        sortOrder: x.sortOrder,
        supersetGroup: x.supersetGroup,
        note: x.note,
      })
      .run();
    tx.insert(sets)
      .values(
        done.map(
          ({
            id: _id,
            createdAt: _c,
            updatedAt: _u,
            isPrWeight: _w,
            isPrE1rm: _e,
            isPrReps: _r,
            ...s
          }) => ({
            ...s,
            workoutExerciseId: weId,
          }),
        ),
      )
      .run();
    exIds.add(x.exerciseId);
  }
  for (const exId of exIds) recomputePrs(tx, toId, exId);
}

/**
 * Closes the editor of a finished workout: unticked sets and empty exercises go, records are
 * re-judged, and a workout left with nothing in it is removed (soft, like a delete).
 */
export function closeEdit(d: SyncDb, workoutId: string) {
  d.transaction((tx) => {
    const w = tx.select().from(workouts).where(eq(workouts.id, workoutId)).get();
    if (!w || w.status !== 'done' || w.deletedAt) return;
    const list = liveExercises(tx, workoutId);
    let left = 0;
    for (const x of list) {
      const all = liveSets(tx, x.id);
      const open = all.filter((s) => !s.completed).map((s) => s.id);
      if (open.length) tx.delete(sets).where(inArray(sets.id, open)).run();
      if (open.length === all.length) tx.delete(we).where(eq(we.id, x.id)).run();
      else left++;
    }
    if (!left)
      tx.update(workouts).set({ deletedAt: Date.now() }).where(eq(workouts.id, workoutId)).run();
    for (const exId of new Set(list.map((x) => x.exerciseId))) recomputePrs(tx, workoutId, exId);
  });
}

/** Deletes (or restores) a finished workout; later records are re-judged either way. */
export function setWorkoutDeleted(d: SyncDb, workoutId: string, deleted: boolean) {
  d.transaction((tx) => {
    tx.update(workouts)
      .set({ deletedAt: deleted ? Date.now() : null })
      .where(eq(workouts.id, workoutId))
      .run();
    const exIds = new Set(liveExercises(tx, workoutId).map((x) => x.exerciseId));
    for (const exId of exIds) recomputePrs(tx, workoutId, exId);
  });
}

// ─── quick log ───────────────────────────────────────────────────────────────────────────────────

/**
 * Quick log (spec §7.2.1 C): the exercise's unticked sets are replaced by the parsed ones, ticked.
 * Returns whether any of them is a record.
 */
export function quickLog(d: SyncDb, weId: string, q: QuickLog): boolean {
  return d.transaction((tx) => {
    const { exercise, workout } = workoutOf(tx, weId);
    const all = liveSets(tx, weId);
    const perSide =
      all.find((s) => s.setType !== 'warmup')?.perSide ?? defaultPerSide(exercise.equipment);
    const rows = quickSets(q, exercise.type, perSide);
    if (!rows) throw new Error('quick log does not fit this exercise');
    const open = all.filter((s) => !s.completed).map((s) => s.id);
    if (open.length) tx.delete(sets).where(inArray(sets.id, open)).run();
    const start = all.filter((s) => s.completed).reduce((m, s) => Math.max(m, s.sortOrder + 1), 0);
    tx.insert(sets)
      .values(
        rows.map((r, n) => ({
          ...r,
          workoutExerciseId: weId,
          sortOrder: start + n,
          completed: true,
        })),
      )
      .run();
    const flags = recomputePrs(tx, workout.id, exercise.id);
    return [...flags.values()].some((f) => f.weight || f.e1rm || f.reps);
  });
}
