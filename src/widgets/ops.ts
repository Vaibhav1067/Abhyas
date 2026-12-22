/**
 * What the widgets show, read in one go, and what a tap writes. Tests pass their own db.
 * Numbers go through the domain functions the Today board uses, so the two never disagree.
 */
import {
  and,
  asc,
  between,
  desc,
  eq,
  getTableName,
  isNotNull,
  isNull,
  lte,
  max,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import { solvedPerDay, solvedSplit } from '@/domain/code';
import {
  dayScore,
  dsaAmount,
  habitsAmount,
  type ScoredHabit,
  tasksAmount,
  workoutAmount,
} from '@/domain/dayscore';
import {
  FOOD_LIMITS,
  nutrientsFor,
  proteinHistory,
  proteinLeft,
  slotForHour,
  sumNutrients,
  wholeGrams,
} from '@/domain/fuel';
import { type DailyTargets, goalDefaults, targetsFromProfile, targetsOn } from '@/domain/goals';
import { habitStats, habitStep, habitTarget, isDone, weekOf } from '@/domain/habits';
import { mochiPose } from '@/domain/mochi';
import { dailyAsk, dsaStreak, heatLevels, pace } from '@/domain/pace';
import { nextRotationIndex, planFor, type Program, rotationRestPassed } from '@/domain/schedule';
import { type AppSettings, readSettings } from '@/domain/settings';
import { trainingDaysPerWeek } from '@/domain/split';
import { compareTasks, countdown, todayView } from '@/domain/tasks';
import {
  brief,
  type BriefInput,
  gymStreak,
  habitsToday,
  longestStreak,
  STREAK_DAYS,
  type Streak,
} from '@/domain/today';
import { addWater, logFood, logQuickProtein } from '@/features/fuel/ops';
import { logHabit, stepHabit } from '@/features/habits/ops';
import { ensureTargets } from '@/features/settings/ops';
import { strings } from '@/strings';
import { addDays, dayKey, type DayKey, isoWeekday, parseDay, weekStart } from '@/utils/dates';

import { HEAT_WEEKS, type HeatLevel, type WidgetData, type WidgetHabit } from './types';

const { foodEntries, foods, foodServings, habitLogs, habits, problemLogs, problems } = schema;
const { programDays, programs, revisitQueue, rotationState, tasks, waterEntries, workouts } =
  schema;

/** SQL names of the tables read below: a write to any other can't change a widget. */
export const WIDGET_TABLES: ReadonlySet<string> = new Set(
  [
    schema.settings,
    schema.profile,
    schema.dailyTargets,
    foodEntries,
    foods,
    foodServings,
    waterEntries,
    problemLogs,
    problems,
    habits,
    habitLogs,
    workouts,
    programs,
    programDays,
    rotationState,
    revisitQueue,
    tasks,
  ].map((t) => getTableName(t)),
);

const settingsOf = (d: SeedDb): AppSettings => readSettings(d.select().from(schema.settings).all());

export function readWidgetLook(d: SeedDb): {
  theme: AppSettings['theme'];
  look: AppSettings['widgets']['look'];
} {
  const { theme, widgets } = settingsOf(d);
  return { theme, look: widgets.look };
}

/** "Tue 22 Dec" */
function dateLabel(day: DayKey): string {
  const at = parseDay(day);
  const weekday = strings.split.weekdays[isoWeekday(day) - 1];
  return `${weekday} ${at.getDate()} ${strings.fuel.months[at.getMonth()]}`;
}

/** The favourite logged last, else the first by name. */
function favourite(d: SeedDb): NonNullable<WidgetData['protein']>['fave'] {
  const row = d
    .select({ food: foods, grams: foodServings.grams })
    .from(foods)
    .innerJoin(foodServings, eq(foods.defaultServingId, foodServings.id))
    .leftJoin(foodEntries, and(eq(foodEntries.foodId, foods.id), isNull(foodEntries.deletedAt)))
    .where(and(eq(foods.isFavorite, true), eq(foods.archived, false)))
    .groupBy(foods.id)
    .orderBy(desc(max(foodEntries.createdAt)), asc(foods.name))
    .get();
  if (!row) return null;
  const { proteinG } = nutrientsFor(row.food, row.grams);
  return { foodId: row.food.id, name: row.food.name, grams: wholeGrams(proteinG) };
}

/** What the module readers share. */
type Ctx = {
  d: SeedDb;
  today: DayKey;
  settings: AppSettings;
  profile: typeof schema.profile.$inferSelect | undefined;
  snaps: (typeof schema.dailyTargets.$inferSelect)[];
  goalsOn: (day: DayKey) => DailyTargets;
};

/** The active split as Today sees it once open. */
function readProgram({ d, today }: Ctx): (Program & { startedDay: DayKey | null }) | null {
  const row = d
    .select({ program: programs, at: rotationState })
    .from(programs)
    .leftJoin(rotationState, eq(rotationState.programId, programs.id))
    .where(eq(programs.isActive, true))
    .get();
  if (!row) return null;
  const { mode, startedDay, id } = row.program;
  const days = d
    .select()
    .from(programDays)
    .where(eq(programDays.programId, id))
    .orderBy(asc(programDays.sortOrder))
    .all();
  let rotationIndex = days.length ? (row.at?.currentDayOrder ?? 0) % days.length : 0;
  // Today moves a rotation past its rest day when it opens (syncRotation); a widget never writes on
  // a read, so it works out the same step, or it would say "rest" until the app is opened
  if (
    mode === 'rotation' &&
    days[rotationIndex]?.kind === 'rest' &&
    rotationRestPassed(row.at?.updatedDay ?? null, today)
  )
    rotationIndex = nextRotationIndex(rotationIndex, days.length);
  return { mode, startedDay, days, rotationIndex };
}

function readGym(ctx: Ctx) {
  const { d, today, settings } = ctx;
  const { overrides } = settings.trainPlan;
  const running = !!d
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.status, 'in_progress'), isNull(workouts.deletedAt)))
    .get();
  const doneDays = new Set(
    d
      .selectDistinct({ day: workouts.day })
      .from(workouts)
      .where(
        and(
          between(workouts.day, addDays(today, -STREAK_DAYS), today),
          eq(workouts.status, 'done'),
          isNull(workouts.deletedAt),
        ),
      )
      .all()
      .map((w) => w.day),
  );
  const program = readProgram(ctx);

  function session(): BriefInput['session'] {
    if (running) return 'running';
    if (doneDays.has(today)) return 'done';
    if (!program) return null;
    const planned = planFor(program, overrides, today, today);
    if (planned.kind === 'none') return null;
    return planned.kind === 'day' ? { day: planned.day.name } : planned.kind;
  }
  const perWeek = program
    ? trainingDaysPerWeek({ name: '', mode: program.mode, days: [...program.days] })
    : 0;
  return {
    tile: {
      running,
      week: {
        done: weekOf(today).map((day) => doneDays.has(day)),
        today: isoWeekday(today) - 1,
        session: session(),
      },
    },
    doneDays,
    streak: gymStreak(doneDays, today, perWeek),
    amount: workoutAmount({ day: today, today, done: doneDays.has(today), program, overrides }),
  };
}

function readProtein({ d, today, goalsOn }: Ctx) {
  const eaten = d
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.day, today), isNull(foodEntries.deletedAt)))
    .all();
  const totals = d
    .select({ day: foodEntries.day, proteinG: sql<number>`sum(${foodEntries.proteinG})` })
    .from(foodEntries)
    .where(
      and(
        between(foodEntries.day, addDays(today, -STREAK_DAYS), today),
        isNull(foodEntries.deletedAt),
      ),
    )
    .groupBy(foodEntries.day)
    .all();
  const history = proteinHistory(
    totals.map((t) => t.day),
    totals,
    (day) => goalsOn(day).proteinGoalG,
  );
  const { proteinG } = sumNutrients(eaten);
  const goalG = goalsOn(today).proteinGoalG;
  return {
    tile: { grams: wholeGrams(proteinG), goalG, fave: favourite(d) },
    grams: proteinG,
    left: proteinLeft(proteinG, goalG),
    streak: dsaStreak(new Set(history.filter((h) => h.hit).map((h) => h.day)), today),
    amount: {
      done: wholeGrams(totals.find((t) => t.day === today)?.proteinG ?? 0),
      of: goalG,
    },
  };
}

function readWater({ d, today, goalsOn }: Ctx): NonNullable<WidgetData['water']> {
  const drunk = d
    .select({ ml: waterEntries.ml })
    .from(waterEntries)
    .where(and(eq(waterEntries.day, today), isNull(waterEntries.deletedAt)))
    .all();
  return { ml: drunk.reduce((sum, w) => sum + w.ml, 0), goalMl: goalsOn(today).waterGoalMl };
}

function readDsa({ d, today, settings, profile, snaps, goalsOn }: Ctx) {
  const before = settings.dsaSolvedBefore;
  // the whole history: "first solved" can't be told from a part of it
  const logs = d
    .select({
      problemId: problemLogs.problemId,
      day: problemLogs.day,
      status: problemLogs.status,
      confidence: problemLogs.confidence,
      createdAt: problemLogs.createdAt,
      difficulty: problems.difficulty,
    })
    .from(problemLogs)
    .innerJoin(problems, eq(problemLogs.problemId, problems.id))
    .where(isNull(problemLogs.deletedAt))
    .all();
  const first = snaps.reduce((min, s) => (s.day < min ? s.day : min), today);
  const perDay = solvedPerDay(logs);
  const solved = before + solvedSplit(logs).total;
  const solvedToday = perDay.get(today) ?? 0;
  const target = profile?.dsaTarget ?? goalDefaults.dsaTarget;
  const targetDay = profile?.dsaTargetDate ?? goalDefaults.dsaTargetDate;
  const p = pace({
    solved,
    solvedToday,
    target,
    startDay: first,
    startSolved: before,
    targetDay,
    today,
  });
  const todayTarget = dailyAsk(p);
  // the heatmap shows practice, so a problem done again counts too, as on the Code screen
  const logsPerDay = new Map<DayKey, number>();
  for (const { day } of logs) logsPerDay.set(day, (logsPerDay.get(day) ?? 0) + 1);
  // a problem whose logs were all deleted has left the queue
  const logged = new Set(logs.map((l) => l.problemId));
  const reviews = d
    .select({ problemId: revisitQueue.problemId })
    .from(revisitQueue)
    .where(lte(revisitQueue.dueDay, today))
    .all()
    .filter((r) => logged.has(r.problemId)).length;
  return {
    tile: { solvedToday, todayTarget, solved, target, daysLeft: p.daysLeft },
    logsPerDay,
    left: Math.max(0, todayTarget - solvedToday),
    reviews,
    streak: dsaStreak(new Set(logsPerDay.keys()), today),
    amount: dsaAmount({
      day: today,
      solvedPerDay: perDay,
      solvedBefore: before,
      target: goalsOn(today).dsaTarget,
      targetDay,
    }),
  };
}

function readHabits({ d, today, settings }: Ctx) {
  // the whole history, as on Today: a habit's streak and its freezes count from its first day
  const logs = d
    .select({ habitId: habitLogs.habitId, day: habitLogs.day, value: habitLogs.value })
    .from(habitLogs)
    .all();
  const valuesOf = new Map<string, Map<DayKey, number>>();
  const lastLogged = new Map<string, DayKey>();
  for (const l of logs) {
    const values = valuesOf.get(l.habitId) ?? new Map<DayKey, number>();
    valuesOf.set(l.habitId, values.set(l.day, l.value));
    if (l.day > (lastLogged.get(l.habitId) ?? '')) lastLogged.set(l.habitId, l.day);
  }
  const all = d
    .select()
    .from(habits)
    .orderBy(asc(habits.sortOrder), asc(habits.createdAt))
    .all()
    .map((h) => ({
      ...h,
      values: valuesOf.get(h.id) ?? new Map<DayKey, number>(),
      lastLogged: lastLogged.get(h.id) ?? null,
    }));
  const due = habitsToday(all, today);
  const dueIds = new Set([...due.rows, ...due.done].map((h) => h.id));
  const tile: WidgetHabit[] = all
    .filter((h) => dueIds.has(h.id))
    .map((h) => ({
      id: h.id,
      name: h.name,
      done: isDone(h, today),
      step: habitStep(h),
      value: h.values.get(today) ?? 0,
      target: habitTarget(h),
    }));
  // X-times-a-week habits count weeks, so they can't sit beside day streaks
  const daily = all.filter((h) => !h.archived && h.schedule.kind !== 'times_per_week');
  return {
    tile,
    all,
    done: due.doneCount,
    total: due.total,
    streak: Math.max(0, ...daily.map((h) => habitStats(h, today, settings.habitFreezes).current)),
    amount: habitsAmount(all, today, today),
  };
}

function readTasks({ d, today }: Ctx, now: number) {
  // open ones with a date, and today's finished ones for the score
  const rows = d
    .select()
    .from(tasks)
    .where(
      and(
        isNull(tasks.deletedAt),
        isNotNull(tasks.dueDay),
        or(isNull(tasks.completedAt), eq(tasks.dueDay, today)),
      ),
    )
    .all();
  const next = rows.filter((t) => t.completedAt === null).sort(compareTasks)[0];
  const left = next && countdown(next, now);
  const due = todayView(rows, now);
  return {
    tile: { next: left ? { id: next.id, title: next.title, ...left } : null },
    due: due.overdue.length + due.today.length,
    amount: tasksAmount(rows, today),
  };
}

/** Share of the habits that counted each day, on the scale of a single habit's own heatmap. */
function habitHeatDays(all: readonly ScoredHabit[], today: DayKey): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  const start = addDays(weekStart(today), -(HEAT_WEEKS - 1) * 7);
  for (let day = start; day <= today; day = addDays(day, 1)) {
    const { done, of } = habitsAmount(all, day, today);
    if (done) out.set(day, done >= of ? 4 : Math.min(3, Math.ceil((done / of) * 4)));
  }
  return out;
}

/** Null until onboarding is done. Throws on a db that isn't migrated yet: the caller shows null. */
export function readWidgetData(d: SeedDb, now: number): WidgetData | null {
  const settings = settingsOf(d);
  if (!settings.onboarded) return null;
  const { modules: on, widgets, scoreWeights } = settings;
  const today = dayKey(now);
  const profile = d.select().from(schema.profile).get();
  const snaps = d.select().from(schema.dailyTargets).all();
  const goalsOn = (day: DayKey) => targetsOn(snaps, day) ?? targetsFromProfile(profile);
  const ctx: Ctx = { d, today, settings, profile, snaps, goalsOn };

  const gym = on.gym ? readGym(ctx) : null;
  const protein = on.protein ? readProtein(ctx) : null;
  // water belongs to the protein module, as on Today
  const water = on.protein ? readWater(ctx) : null;
  const dsa = on.dsa ? readDsa(ctx) : null;
  const rituals = on.habits ? readHabits(ctx) : null;
  const due = on.deadlines ? readTasks(ctx, now) : null;

  const streaks = Object.entries({ gym, protein, dsa, habits: rituals }).flatMap(
    ([key, m]): Streak[] => (m ? [{ key: key as Streak['key'], days: m.streak }] : []),
  );
  const longest = longestStreak(streaks) ?? null;
  const session = gym?.tile.week.session ?? null;

  const heatDays = {
    dsa: () => dsa?.logsPerDay,
    gym: () => gym && new Map([...gym.doneDays].map((day) => [day, 4])),
    habits: () => rituals && habitHeatDays(rituals.all, today),
  }[widgets.heat]();
  const levels = heatDays && (heatLevels(heatDays, today, HEAT_WEEKS) as HeatLevel[]);

  return {
    dateLabel: dateLabel(today),
    protein: protein && protein.tile,
    water,
    dsa: dsa && dsa.tile,
    habits: rituals && rituals.tile,
    gym: gym && gym.tile,
    brief: brief({
      session,
      proteinLeftG: protein && protein.left,
      dsa: dsa && { left: dsa.left, reviews: dsa.reviews, solvedToday: dsa.tile.solvedToday },
      due: due && due.due,
      habitsLeft: rituals && rituals.total - rituals.done,
    }),
    streak:
      widgets.ember === 'longest'
        ? longest
        : (streaks.find((s) => s.key === widgets.ember) ?? null),
    deadlines: due && due.tile,
    // no score before the app had goals to score against, as in Insights
    score: snaps.some((s) => s.day <= today)
      ? dayScore(
          {
            protein: protein && protein.amount,
            workout: gym && gym.amount,
            dsa: dsa && dsa.amount,
            habits: rituals && rituals.amount,
            tasks: due && due.amount,
          },
          scoreWeights,
          on,
        ).score
      : null,
    heat: levels
      ? {
          source: widgets.heat,
          levels: Array.from({ length: HEAT_WEEKS * 7 }, (_, i) => levels[i] ?? null),
          today: levels.length - 1,
        }
      : null,
    mochi: mochiPose({
      hour: new Date(now).getHours(),
      streak: longest,
      session,
      protein: protein && {
        grams: protein.grams,
        goalG: protein.tile.goalG,
        waterMl: water?.ml ?? 0,
      },
      dsa: dsa && { solvedToday: dsa.tile.solvedToday, left: dsa.left },
      habits: rituals && { done: rituals.done, total: rituals.total },
    }),
  };
}

const within = ([lo, hi]: readonly [number, number]) => z.number().min(lo).max(hi);
/** The taps that write. `open` never gets here: Android opens the link itself. */
const tapSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('protein'), grams: within(FOOD_LIMITS.quickProtein) }),
  z.object({ type: z.literal('food'), foodId: z.string() }),
  z.object({ type: z.literal('water'), ml: within(FOOD_LIMITS.waterMl) }),
  z.object({ type: z.literal('habit'), habitId: z.string(), done: z.boolean() }),
]);

/**
 * Writes one tap to today. `action` is whatever the home screen sent back, perhaps from a widget
 * drawn days ago: anything malformed, deleted or from before a reset does nothing.
 */
export function applyWidgetAction(d: SeedDb, action: unknown, now: number): void {
  const parsed = tapSchema.safeParse(action);
  if (!parsed.success || !settingsOf(d).onboarded) return;
  const a = parsed.data;
  const day = dayKey(now);
  const mealSlot = slotForHour(new Date(now).getHours());
  // the app may not be opened today: the day still needs its goals on record
  ensureTargets(d, day);

  if (a.type === 'protein') {
    logQuickProtein(d, { day, mealSlot, proteinG: a.grams, label: null });
  } else if (a.type === 'water') {
    addWater(d, day, a.ml, now);
  } else if (a.type === 'food') {
    const food = d
      .select()
      .from(foods)
      .where(and(eq(foods.id, a.foodId), eq(foods.archived, false)))
      .get();
    if (!food?.defaultServingId) return;
    logFood(d, { day, mealSlot, foodId: food.id, servingId: food.defaultServingId, quantity: 1 });
  } else {
    const habit = d
      .select()
      .from(habits)
      .where(and(eq(habits.id, a.habitId), eq(habits.archived, false)))
      .get();
    if (!habit) return;
    if (habit.type !== 'yes_no') {
      stepHabit(d, habit.id, day, habitStep(habit), habitTarget(habit));
      return;
    }
    logHabit(d, habit.id, day, a.done ? 1 : 0);
  }
}
