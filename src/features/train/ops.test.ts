import Database from 'better-sqlite3';
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { exerciseSeeds, seedExerciseId } from '@/db/seed/exercises';
import { runSeeds } from '@/db/seed/runner';
import { BACKUP_FORMAT, parseBackup, SCHEMA_VERSION } from '@/domain/backup';
import { presetSplit } from '@/domain/split';
import { replaceAllData, saveSplit, setSetting, TABLE_COLUMNS } from '@/features/settings/ops';

import { parseQuickLog } from '@/domain/quicklog';

import { logCardio, saveBodyWeight, saveMeasurements, setBodyWeightDeleted } from './logs';
import {
  activateProgram,
  closeEdit,
  discardWorkout,
  logPastWorkout,
  quickLog,
  setWorkoutDeleted,
  addTemplateExercise,
  addWarmups,
  addWorkoutExercise,
  createProgram,
  duplicateSet,
  ensureDayTemplates,
  finishWorkout,
  moveProgramDay,
  previewWorkout,
  removeExercise,
  replaceWorkoutExercise,
  saveExercise,
  setCompleted,
  setSetDeleted,
  startWorkout,
  syncRotation,
  toggleSupersetWithNext,
  updateSet,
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

const TUE = '2026-12-15';
const T0 = new Date(2026, 11, 15, 18, 0).getTime();
const prefs = { overload: { upperKg: 2.5, lowerKg: 5 } };
const BENCH = seedExerciseId('barbell-bench-press');

const days = (db: Db) =>
  db.select().from(schema.programDays).orderBy(schema.programDays.sortOrder).all();
const dayNamed = (db: Db, name: string) => days(db).find((d) => d.name === name)!;
const exercisesOf = (db: Db, workoutId: string) =>
  db
    .select()
    .from(schema.workoutExercises)
    .where(
      and(
        eq(schema.workoutExercises.workoutId, workoutId),
        isNull(schema.workoutExercises.deletedAt),
      ),
    )
    .orderBy(schema.workoutExercises.sortOrder)
    .all();
const setsOf = (db: Db, weId: string) =>
  db
    .select()
    .from(schema.sets)
    .where(and(eq(schema.sets.workoutExerciseId, weId), isNull(schema.sets.deletedAt)))
    .orderBy(schema.sets.sortOrder)
    .all();

/** A PPL week with templates, and a Push workout started at T0. */
function pushWorkout(db: Db, at = T0, day = TUE) {
  ensureDayTemplates(db);
  const push = dayNamed(db, 'Push');
  return startWorkout(db, { programDayId: push.id, now: at, day, prefs });
}

/** Ticks every set of the first exercise (bench) with the given weight × reps. */
function logBench(db: Db, workoutId: string, weight: number, reps: number) {
  const bench = exercisesOf(db, workoutId)[0];
  for (const s of setsOf(db, bench.id)) {
    updateSet(db, s.id, { weightKg: weight, reps });
    setCompleted(db, s.id, true);
  }
  return bench;
}

describe('exercise seed (step 3)', () => {
  it('seeds every exercise once, even after a lost seed_meta', () => {
    const db = freshDb();
    db.delete(schema.seedMeta).run();
    runSeeds(db);
    expect(db.select().from(schema.exercises).all()).toHaveLength(exerciseSeeds.length);
  });
});

describe('backups across the M4 migration', () => {
  it('a pre-M4 backup (schema 1, no new columns) still parses and restores', () => {
    expect(SCHEMA_VERSION).toBe(2);
    const db = freshDb();
    const old = JSON.stringify({
      format: BACKUP_FORMAT,
      appVersion: '0.1.0',
      schemaVersion: 1,
      exportedAt: 0,
      tables: {
        seed_meta: [{ id: 1, version: 2, createdAt: 0, updatedAt: 0 }],
        exercises: [
          {
            id: 'mine',
            name: 'Zercher squat',
            primaryMuscle: 'quads',
            secondaryMuscles: [],
            equipment: 'barbell',
            type: 'weight_reps',
            notes: null,
            isCustom: true,
            archived: false,
            createdAt: 0,
            updatedAt: 0,
          },
        ],
        templates: [
          { id: 't', name: 'Legs', sortOrder: 0, archived: false, createdAt: 0, updatedAt: 0 },
        ],
        template_exercises: [
          {
            id: 'te',
            templateId: 't',
            exerciseId: 'mine',
            sortOrder: 0,
            targetSets: 3,
            repMin: 5,
            repMax: 8,
            restSec: 120,
            supersetGroup: null,
            createdAt: 0,
            updatedAt: 0,
          },
        ],
      },
    });
    const parsed = parseBackup(old, { columns: TABLE_COLUMNS });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    replaceAllData(db, parsed.backup.tables);
    // the old seed version (2) makes the exercise library seed (3) run on top
    expect(db.select().from(schema.exercises).all()).toHaveLength(exerciseSeeds.length + 1);
    expect(db.select().from(schema.templateExercises).get()?.notes).toBeNull();
  });
});

describe('library', () => {
  const input = {
    name: 'Zercher squat',
    primaryMuscle: 'quads',
    secondaryMuscles: ['glutes', 'quads'],
    equipment: 'barbell',
    type: 'weight_reps',
    weightStep: null,
    notes: null,
  } as const;

  it('creates a custom exercise, refuses a duplicate name', () => {
    const db = freshDb();
    const id = saveExercise(db, { ...input, secondaryMuscles: ['glutes', 'quads'] });
    const row = db.select().from(schema.exercises).where(eq(schema.exercises.id, id)).get()!;
    expect(row).toMatchObject({ isCustom: true, secondaryMuscles: ['glutes'] });
    expect(() =>
      saveExercise(db, { ...input, secondaryMuscles: [], name: 'back SQUAT' }),
    ).toThrow();
  });

  it('a seeded exercise only takes a weight step and notes', () => {
    const db = freshDb();
    saveExercise(db, { ...input, secondaryMuscles: [], name: 'Renamed', weightStep: 1 }, BENCH);
    const row = db.select().from(schema.exercises).where(eq(schema.exercises.id, BENCH)).get()!;
    expect(row).toMatchObject({ name: 'Barbell bench press', weightStep: 1 });
  });

  it('deletes an unused custom exercise, archives a used one and any seeded one', () => {
    const db = freshDb();
    const a = saveExercise(db, { ...input, secondaryMuscles: [] });
    expect(removeExercise(db, a)).toBe('deleted');
    const b = saveExercise(db, { ...input, secondaryMuscles: [] });
    saveSplit(db, presetSplit('ppl'), TUE);
    addTemplateExercise(db, dayNamed(db, 'Legs').id, b);
    expect(removeExercise(db, b)).toBe('archived');
    expect(removeExercise(db, BENCH)).toBe('archived');
  });
});

describe('split templates', () => {
  it('fills each training day once from its name; rest days get none', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    ensureDayTemplates(db);
    ensureDayTemplates(db);
    expect(db.select().from(schema.templates).all()).toHaveLength(6);
    const push = dayNamed(db, 'Push');
    const items = db
      .select()
      .from(schema.templateExercises)
      .where(eq(schema.templateExercises.templateId, push.templateId!))
      .all();
    expect(items).toHaveLength(6);
    expect(days(db).find((d) => d.kind === 'rest')?.templateId).toBeNull();
  });

  it('supersets link 2–3 neighbours and unlink again', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    ensureDayTemplates(db);
    const tid = dayNamed(db, 'Push').templateId!;
    const rows = () =>
      db
        .select()
        .from(schema.templateExercises)
        .where(eq(schema.templateExercises.templateId, tid))
        .orderBy(schema.templateExercises.sortOrder)
        .all();
    const [a, b] = rows();
    toggleSupersetWithNext(db, a.id);
    toggleSupersetWithNext(db, b.id);
    const g = rows().map((r) => r.supersetGroup);
    expect(g[0]).not.toBeNull();
    expect(g.slice(0, 3)).toEqual([g[0], g[0], g[0]]);
    expect(() => toggleSupersetWithNext(db, rows()[2].id)).toThrow('superset too big');
    toggleSupersetWithNext(db, a.id); // a leaves; b + c stay a pair
    const after = rows().map((r) => r.supersetGroup);
    expect(after[0]).toBeNull();
    expect(after[1]).not.toBeNull();
    expect(after[1]).toBe(after[2]);
  });

  it('moving a fixed day trades weekdays', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const pull = days(db).find((d) => d.weekday === 2)!;
    moveProgramDay(db, pull.id, -1);
    expect(days(db).find((d) => d.id === pull.id)?.weekday).toBe(1);
  });

  it('a new program becomes active; the old one and its workouts stay', () => {
    const db = freshDb();
    const first = saveSplit(db, presetSplit('ppl'), TUE);
    const w = pushWorkout(db);
    finishWorkout(db, w, { now: T0 + 1, today: TUE, overrides: {} });
    const second = createProgram(db, presetSplit('upperLower'), TUE);
    expect(second).not.toBe(first);
    const active = db
      .select()
      .from(schema.programs)
      .where(eq(schema.programs.isActive, true))
      .all();
    expect(active.map((p) => p.id)).toEqual([second]);
    activateProgram(db, first);
    expect(db.select().from(schema.profile).get()?.split).toBe(presetSplit('ppl').name);
    expect(db.select().from(schema.workouts).get()?.programDayId).not.toBeNull();
  });
});

describe('live workout', () => {
  it('starts from the template, survives a reload, and only one runs at a time', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const id = pushWorkout(db);
    expect(pushWorkout(db)).toBe(id);
    const ex = exercisesOf(db, id);
    expect(ex).toHaveLength(6);
    expect(setsOf(db, ex[0].id)).toHaveLength(4);
    // no history: reps from the top of the range, no weight
    expect(setsOf(db, ex[0].id)[0]).toMatchObject({ weightKg: null, reps: 10, completed: false });
  });

  it('a workout started at 23:50 belongs to that day', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const late = new Date(2026, 11, 15, 23, 50).getTime();
    const id = pushWorkout(db, late, TUE);
    logBench(db, id, 60, 5);
    finishWorkout(db, id, { now: late + 3600000, today: '2026-12-16', overrides: {} });
    expect(db.select().from(schema.workouts).get()).toMatchObject({ day: TUE, status: 'done' });
  });

  it('one finished hours late ended with its last set', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const id = pushWorkout(db);
    logBench(db, id, 60, 5);
    const last = T0 + 50 * 60000;
    db.update(schema.sets).set({ updatedAt: last }).run();
    finishWorkout(db, id, { now: T0 + 17 * 3600000, today: '2026-12-16', overrides: {} });
    expect(db.select().from(schema.workouts).get()?.endedAt).toBe(last);
  });

  it('a first-time weight carries over to the working sets that have none', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const bench = exercisesOf(db, pushWorkout(db))[0];
    const ids = setsOf(db, bench.id).map((s) => s.id);
    const weights = () => setsOf(db, bench.id).map((s) => s.weightKg);
    expect(weights().every((x) => x === null)).toBe(true);
    updateSet(db, ids[2], { weightKg: 50 });
    updateSet(db, ids[1], { weightKg: 60 });
    setCompleted(db, ids[1], true);
    // not back to the one before, not over one already chosen
    expect(weights()).toEqual([null, 60, 50, ...ids.slice(3).map(() => 60)]);
  });

  it('pre-fills from last time, suggests overload, and flags a PR on the second workout', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    const first = logBench(db, w1, 60, 10);
    // first-ever session: nothing to beat
    expect(setsOf(db, first.id).some((s) => s.isPrWeight || s.isPrE1rm)).toBe(false);
    finishWorkout(db, w1, { now: T0 + 3600000, today: TUE, overrides: {} });
    // other exercises had nothing ticked: dropped on finish
    expect(exercisesOf(db, w1)).toHaveLength(1);

    const later = T0 + 2 * 86400000;
    const w2 = pushWorkout(db, later, '2026-12-17');
    const bench = exercisesOf(db, w2)[0];
    // every set hit 10 = top of 6–10: +2.5 kg, reps back to 6
    expect(setsOf(db, bench.id)[0]).toMatchObject({ weightKg: 62.5, reps: 6 });
    const s = setsOf(db, bench.id)[0];
    const tick = setCompleted(db, s.id, true);
    expect(tick.pr.weight).toBe(true);
    expect(tick.restSec).toBe(150);
    // unticking clears the flag
    setCompleted(db, s.id, false);
    expect(setsOf(db, bench.id)[0].isPrWeight).toBe(false);
  });

  it('warm-ups are excluded from PRs and go before the working sets', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    logBench(db, w1, 100, 5);
    finishWorkout(db, w1, { now: T0 + 1, today: TUE, overrides: {} });
    const w2 = pushWorkout(db, T0 + 86400000, '2026-12-16');
    const bench = exercisesOf(db, w2)[0];
    updateSet(db, setsOf(db, bench.id)[0].id, { weightKg: 100 });
    const plates = [25, 20, 15, 10, 5, 2.5, 1.25].map((kg) => ({ kg, count: 4 }));
    expect(addWarmups(db, bench.id, plates)).toBe(4);
    expect(addWarmups(db, bench.id, plates)).toBe(0);
    const list = setsOf(db, bench.id);
    expect(list.slice(0, 4).map((s) => [s.setType, s.weightKg])).toEqual([
      ['warmup', 20],
      ['warmup', 40],
      ['warmup', 60],
      ['warmup', 80],
    ]);
    const heavyWarm = list[3];
    updateSet(db, heavyWarm.id, { weightKg: 150 });
    expect(setCompleted(db, heavyWarm.id, true).pr.weight).toBe(false);
  });

  it('supersets share one rest: none after A, rest after B', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    ensureDayTemplates(db);
    const tid = dayNamed(db, 'Push').templateId!;
    const first = db
      .select()
      .from(schema.templateExercises)
      .where(eq(schema.templateExercises.templateId, tid))
      .orderBy(schema.templateExercises.sortOrder)
      .get()!;
    toggleSupersetWithNext(db, first.id);
    const w = pushWorkout(db);
    const [a, b] = exercisesOf(db, w);
    expect(setCompleted(db, setsOf(db, a.id)[0].id, true).restSec).toBeNull();
    expect(setCompleted(db, setsOf(db, b.id)[0].id, true).restSec).toBe(150);
    // a warm-up rests on its own and doesn't shift the rounds
    updateSet(db, setsOf(db, a.id)[1].id, { setType: 'warmup' });
    expect(setCompleted(db, setsOf(db, a.id)[1].id, true).restSec).not.toBeNull();
    expect(setCompleted(db, setsOf(db, a.id)[2].id, true).restSec).toBeNull();
  });

  it('add, duplicate, remove sets; add and replace exercises keep done work', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w = pushWorkout(db);
    const bench = exercisesOf(db, w)[0];
    const [s1] = setsOf(db, bench.id);
    updateSet(db, s1.id, { weightKg: 60 });
    const dup = duplicateSet(db, bench.id, s1.id);
    expect(setsOf(db, bench.id)[1]).toMatchObject({ id: dup, weightKg: 60 });
    setSetDeleted(db, dup, true);
    expect(setsOf(db, bench.id)).toHaveLength(4);
    setSetDeleted(db, dup, false);
    expect(setsOf(db, bench.id)).toHaveLength(5);

    setCompleted(db, s1.id, true);
    const db1 = replaceWorkoutExercise(db, bench.id, seedExerciseId('dumbbell-bench-press'), prefs);
    expect(db1).not.toBe(bench.id);
    expect(setsOf(db, bench.id).map((s) => s.completed)).toEqual([true]);
    expect(setsOf(db, db1)).toHaveLength(4);
    expect(setsOf(db, db1)[0].perSide).toBe(true);
    const list = exercisesOf(db, w).map((x) => x.id);
    expect(list.indexOf(db1)).toBe(list.indexOf(bench.id) + 1);

    const added = addWorkoutExercise(db, w, seedExerciseId('plank'), prefs);
    expect(exercisesOf(db, w).at(-1)?.id).toBe(added);
    expect(() => updateSet(db, s1.id, { rpe: 11 })).toThrow();
  });
});

describe('rotation', () => {
  it('moves on only after today’s session is logged, and past a rest day by itself', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('pplRotation'), TUE);
    syncRotation(db, TUE);
    ensureDayTemplates(db);
    const index = () => db.select().from(schema.rotationState).get()!.currentDayOrder;
    const order = days(db);
    // a different workout (Legs) does not move the cycle
    const legs = startWorkout(db, { programDayId: order[2].id, now: T0, day: TUE, prefs });
    logBench(db, legs, 60, 5);
    finishWorkout(db, legs, { now: T0 + 1, today: TUE, overrides: {} });
    expect(index()).toBe(0);
    // today's session (Push) does
    const push = startWorkout(db, { programDayId: order[0].id, now: T0 + 2, day: TUE, prefs });
    logBench(db, push, 60, 5);
    finishWorkout(db, push, { now: T0 + 3, today: TUE, overrides: {} });
    expect(index()).toBe(1);
    // to the rest day (index 3) and past it after a full day on it
    db.update(schema.rotationState).set({ currentDayOrder: 3, updatedDay: TUE }).run();
    syncRotation(db, '2026-12-16');
    expect(index()).toBe(3);
    syncRotation(db, '2026-12-17');
    expect(index()).toBe(0);
  });

  it('finishing with nothing ticked discards the workout and keeps the cycle', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('pplRotation'), TUE);
    syncRotation(db, TUE);
    ensureDayTemplates(db);
    const push = startWorkout(db, { programDayId: days(db)[0].id, now: T0, day: TUE, prefs });
    expect(finishWorkout(db, push, { now: T0 + 1, today: TUE, overrides: {} })).toBe(false);
    expect(db.select().from(schema.workouts).all()).toHaveLength(0);
    expect(db.select().from(schema.rotationState).get()!.currentDayOrder).toBe(0);
  });

  it('moving days reads a pointer left past the end as it wraps', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('pplRotation'), TUE);
    syncRotation(db, TUE);
    const n = days(db).length;
    // pointer n + 1 means day 1; moving day 1 down carries the pointer to day 2
    db.update(schema.rotationState)
      .set({ currentDayOrder: n + 1 })
      .run();
    moveProgramDay(db, days(db)[1].id, 1);
    expect(db.select().from(schema.rotationState).get()!.currentDayOrder).toBe(2);
  });
});

describe('past workouts and history', () => {
  const benchPrs = (db: Db, workoutId: string) =>
    setsOf(db, exercisesOf(db, workoutId)[0].id).map((x) => x.isPrWeight);
  const twoSessions = () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    logBench(db, w1, 100, 5);
    finishWorkout(db, w1, { now: T0 + 1, today: TUE, overrides: {} });
    const w2 = pushWorkout(db, T0 + 2 * 86400000, '2026-12-17');
    logBench(db, w2, 105, 5);
    finishWorkout(db, w2, { now: T0 + 2 * 86400000 + 1, today: '2026-12-17', overrides: {} });
    return { db, w1, w2 };
  };

  it('editing an earlier session re-judges the records after it', () => {
    const { db, w1, w2 } = twoSessions();
    expect(benchPrs(db, w2)[0]).toBe(true);
    const old = setsOf(db, exercisesOf(db, w1)[0].id)[0];
    updateSet(db, old.id, { weightKg: 110 });
    expect(benchPrs(db, w2).some(Boolean)).toBe(false);
    updateSet(db, old.id, { weightKg: 100 });
    expect(benchPrs(db, w2)[0]).toBe(true);
  });

  it('deleting an earlier session re-judges later ones; undo restores them', () => {
    const { db, w1, w2 } = twoSessions();
    setWorkoutDeleted(db, w1, true);
    // w2 is now the first session: nothing to beat
    expect(benchPrs(db, w2).some(Boolean)).toBe(false);
    setWorkoutDeleted(db, w1, false);
    expect(benchPrs(db, w2)[0]).toBe(true);
  });

  it('logs a session after the fact, only for an earlier day', () => {
    const { db, w2 } = twoSessions();
    const push = dayNamed(db, 'Push');
    const o = { programDayId: push.id, today: '2026-12-18', copyLast: false, prefs };
    expect(() => logPastWorkout(db, { ...o, day: '2026-12-18' })).toThrow();
    expect(() => logPastWorkout(db, { ...o, day: '2026-12-19' })).toThrow();
    // a heavier session logged before both, via quick log, takes w2's record away
    const past = logPastWorkout(db, { ...o, day: '2026-12-13' });
    const w = db.select().from(schema.workouts).where(eq(schema.workouts.id, past)).get()!;
    expect(w).toMatchObject({ status: 'done', day: '2026-12-13' });
    expect(new Date(w.startedAt).getHours()).toBe(18);
    const bench = exercisesOf(db, past)[0];
    expect(setsOf(db, bench.id).every((x) => !x.completed)).toBe(true);
    quickLog(db, bench.id, parseQuickLog('5x5@120')!);
    expect(setsOf(db, bench.id).map((x) => [x.weightKg, x.reps, x.completed])).toEqual(
      Array(5).fill([120, 5, true]),
    );
    expect(benchPrs(db, w2).some(Boolean)).toBe(false);
    // closing the editor drops the untouched exercises, keeps bench
    closeEdit(db, past);
    expect(exercisesOf(db, past)).toHaveLength(1);
  });

  it('copies the last session of the split day; an empty log is removed on close', () => {
    const { db } = twoSessions();
    const push = dayNamed(db, 'Push');
    const o = { programDayId: push.id, today: '2026-12-19', prefs };
    const copy = logPastWorkout(db, { ...o, day: '2026-12-18', copyLast: true });
    const bench = exercisesOf(db, copy);
    expect(bench).toHaveLength(1);
    expect(setsOf(db, bench[0].id).map((x) => [x.weightKg, x.completed, x.isPrWeight])).toEqual(
      Array(4).fill([105, true, false]),
    );
    const blank = logPastWorkout(db, { ...o, day: '2026-12-16', copyLast: false });
    closeEdit(db, blank);
    const row = db.select().from(schema.workouts).where(eq(schema.workouts.id, blank)).get()!;
    expect(row.deletedAt).not.toBeNull();
  });

  it('quick log refuses a line that does not fit the exercise', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w = pushWorkout(db);
    const bench = exercisesOf(db, w)[0];
    expect(() => quickLog(db, bench.id, parseQuickLog('3x12')!)).toThrow();
    expect(setsOf(db, bench.id).length).toBeGreaterThan(0);
  });

  it('a deload week prefills −10 % and fewer sets', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    logBench(db, w1, 100, 6);
    finishWorkout(db, w1, { now: T0 + 1, today: TUE, overrides: {} });
    const push = dayNamed(db, 'Push');
    const w2 = startWorkout(db, {
      programDayId: push.id,
      now: T0 + 7 * 86400000,
      day: '2026-12-22',
      prefs: { ...prefs, deload: true },
    });
    const list = setsOf(db, exercisesOf(db, w2)[0].id);
    // bench is 4 sets: a third fewer is 3
    expect(list).toHaveLength(3);
    expect(list[0].weightKg).toBe(90);
  });

  it('a light or hard day changes the sets but never the weight, and leaves no trace', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    logBench(db, w1, 100, 6);
    finishWorkout(db, w1, { now: T0 + 1, today: TUE, overrides: {} });
    const programDayId = dayNamed(db, 'Push').id;
    const DAY = 86400000;
    let n = 0;
    const session = (effort: 'light' | 'normal' | 'hard') => {
      n += 1;
      const o = { programDayId, now: T0 + n * DAY, prefs: { ...prefs, effort } };
      const preview = previewWorkout(db, o)[0].sets;
      const id = startWorkout(db, { ...o, day: TUE });
      const list = setsOf(db, exercisesOf(db, id)[0].id);
      // the preview shows what the workout then holds
      expect(list.map((s) => [s.weightKg, s.reps])).toEqual(
        preview.map((s) => [s.weightKg, s.reps]),
      );
      logBench(db, id, 100, 6);
      finishWorkout(db, id, { now: T0 + n * DAY + 1, today: TUE, overrides: {} });
      return list.map((s) => s.weightKg);
    };
    expect(session('light')).toEqual([100, 100, 100]);
    expect(session('normal')).toEqual([100, 100, 100, 100]);
    expect(session('hard')).toEqual([100, 100, 100, 100, 100]);
    expect(session('normal')).toEqual([100, 100, 100, 100]);
  });

  it('a light day keeps the heavier last sets for next time, even twice in a row', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const programDayId = (ensureDayTemplates(db), dayNamed(db, 'Push').id);
    let n = 0;
    const session = (effort: 'light' | 'normal', type?: number[]) => {
      n += 1;
      const at = T0 + n * 86400000;
      const id = startWorkout(db, { programDayId, now: at, day: TUE, prefs: { ...prefs, effort } });
      const list = setsOf(db, exercisesOf(db, id)[0].id);
      list.forEach((s, i) => {
        if (type) updateSet(db, s.id, { weightKg: type[i], reps: 5 });
        setCompleted(db, s.id, true);
      });
      finishWorkout(db, id, { now: at + 1, today: TUE, overrides: {} });
      return list.map((s) => s.weightKg);
    };
    session('normal', [60, 70, 80, 90]);
    expect(session('light')).toEqual([60, 70, 80]);
    expect(session('light')).toEqual([60, 70, 80]);
    expect(session('normal')).toEqual([60, 70, 80, 90]);
  });

  it('an exercise swapped in on a light day gets no overload step and keeps the set count', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    logBench(db, w1, 60, 10);
    finishWorkout(db, w1, { now: T0 + 1, today: TUE, overrides: {} });
    const swapped = (effort: 'light' | 'normal', n: number) => {
      const id = startWorkout(db, {
        programDayId: dayNamed(db, 'Push').id,
        now: T0 + n * 86400000,
        day: TUE,
        prefs: { ...prefs, effort },
      });
      const second = exercisesOf(db, id)[1];
      const count = setsOf(db, second.id).length;
      const list = setsOf(db, replaceWorkoutExercise(db, second.id, BENCH, prefs));
      expect(list).toHaveLength(count);
      discardWorkout(db, id);
      return list[0].weightKg;
    };
    expect(swapped('light', 1)).toBe(60);
    expect(swapped('normal', 2)).toBe(62.5);
  });

  it('a light day skips the overload step', () => {
    const db = freshDb();
    saveSplit(db, presetSplit('ppl'), TUE);
    const w1 = pushWorkout(db);
    logBench(db, w1, 60, 10);
    finishWorkout(db, w1, { now: T0 + 1, today: TUE, overrides: {} });
    const o = { programDayId: dayNamed(db, 'Push').id, now: T0 + 86400000 };
    const kgOn = (effort: 'light' | 'normal') =>
      previewWorkout(db, { ...o, prefs: { ...prefs, effort } })[0].sets[0].weightKg;
    expect(kgOn('normal')).toBe(62.5);
    expect(kgOn('light')).toBe(60);
  });
});

describe('body and cardio logs', () => {
  const today = '2026-12-19';
  it('weigh-ins: range, no future days, edit, delete', () => {
    const db = freshDb();
    expect(() => saveBodyWeight(db, { day: today, weightKg: 5, today })).toThrow();
    expect(() => saveBodyWeight(db, { day: '2026-12-20', weightKg: 70, today })).toThrow();
    const id = saveBodyWeight(db, { day: today, weightKg: 70.04, today });
    saveBodyWeight(db, { day: '2026-12-18', weightKg: 71, today }, id);
    const rows = () => db.select().from(schema.bodyWeightLog).all();
    expect(rows()[0]).toMatchObject({ day: '2026-12-18', weightKg: 71 });
    setBodyWeightDeleted(db, id, true);
    expect(rows()[0].deletedAt).not.toBeNull();
  });
  it('measurements need at least one value in range', () => {
    const db = freshDb();
    expect(() => saveMeasurements(db, { day: today, today, values: {} })).toThrow();
    expect(() => saveMeasurements(db, { day: today, today, values: { waistCm: 2 } })).toThrow();
    saveMeasurements(db, { day: today, today, values: { waistCm: 80, armCm: null } });
    expect(db.select().from(schema.bodyMeasurements).get()).toMatchObject({
      waistCm: 80,
      armCm: null,
    });
  });
  it('cardio: known type, minutes and distance in range', () => {
    const db = freshDb();
    const base = { day: today, today, type: 'run', minutes: 30, distanceKm: 5 };
    expect(() => logCardio(db, { ...base, type: 'dance' })).toThrow();
    expect(() => logCardio(db, { ...base, minutes: 0 })).toThrow();
    expect(() => logCardio(db, { ...base, distanceKm: 0 })).toThrow();
    logCardio(db, { ...base, distanceKm: null });
    expect(db.select().from(schema.cardioLog).all()).toHaveLength(1);
  });
});

describe('review fixes', () => {
  const DB_PRESS = seedExerciseId('dumbbell-bench-press');
  const dumbbellWorkout = () => {
    const db = freshDb();
    const w = startWorkout(db, { programDayId: null, now: T0, day: TUE, prefs });
    const weId = addWorkoutExercise(db, w, DB_PRESS, prefs);
    return { db, w, weId };
  };

  it('two past logs on one day keep a strict order: no double record', () => {
    const { db } = (() => {
      const db = freshDb();
      saveSplit(db, presetSplit('ppl'), TUE);
      ensureDayTemplates(db);
      return { db };
    })();
    const o = {
      programDayId: dayNamed(db, 'Push').id,
      day: '2026-12-13',
      today: TUE,
      copyLast: false,
      prefs,
    };
    const a = logPastWorkout(db, o);
    const b = logPastWorkout(db, o);
    const at = (id: string) =>
      db.select().from(schema.workouts).where(eq(schema.workouts.id, id)).get()!.startedAt;
    expect(at(b) - at(a)).toBe(60_000);
    quickLog(db, exercisesOf(db, a)[0].id, parseQuickLog('1x5@100')!);
    quickLog(db, exercisesOf(db, b)[0].id, parseQuickLog('1x5@100')!);
    const prs = [a, b]
      .flatMap((id) => setsOf(db, exercisesOf(db, id)[0].id))
      .filter((x) => x.isPrWeight);
    expect(prs).toHaveLength(0);
  });

  it('per-side warm-ups ramp the per-hand weight in whole steps', () => {
    const { db, weId } = dumbbellWorkout();
    const first = setsOf(db, weId)[0];
    updateSet(db, first.id, { weightKg: 22, perSide: true, reps: 8 });
    addWarmups(db, weId, []);
    const ramp = setsOf(db, weId).filter((x) => x.setType === 'warmup');
    expect(ramp.length).toBeGreaterThan(0);
    for (const x of ramp) {
      expect(x.perSide).toBe(true);
      expect(x.weightKg! % 2).toBe(0);
    }
  });

  it('quick log follows the per-side choice already on the sets', () => {
    const { db, weId } = dumbbellWorkout();
    for (const x of setsOf(db, weId)) updateSet(db, x.id, { perSide: false });
    quickLog(db, weId, parseQuickLog('2x10@40')!);
    expect(setsOf(db, weId).every((x) => !x.perSide)).toBe(true);
  });

  it('deleting the timed set, finishing or discarding stops the stopwatch', () => {
    const { db, w, weId } = dumbbellWorkout();
    const timer = () =>
      db.select().from(schema.settings).where(eq(schema.settings.key, 'setTimer')).get()?.value;
    const [s1, s2] = setsOf(db, weId);
    setSetting(db, 'setTimer', { setId: s1.id, startedAt: T0 });
    setSetDeleted(db, s2.id, true);
    expect(timer()).toMatchObject({ setId: s1.id });
    setSetDeleted(db, s1.id, true);
    expect(timer()).toBeUndefined();
    setSetting(db, 'setTimer', { setId: s2.id, startedAt: T0 });
    discardWorkout(db, w);
    expect(timer()).toBeUndefined();
  });
});
