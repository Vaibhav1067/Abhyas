/**
 * Day Score (spec §7.8): 0–100, a weighted mix of protein, the planned workout, the DSA target,
 * habits and tasks. A part that doesn't apply (rest day, module off, nothing due) is null and drops
 * out; the weights that are left share the whole score. Pure: no React, no DB.
 */
import { z } from 'zod';

import { dayKey, type DayKey, isoWeekday } from '@/utils/dates';

import { type HabitLite, isDone, weekOf } from './habits';
import { pace } from './pace';
import { type Overrides, planFor, type Program } from './schedule';
import type { ModuleKey, Modules } from './settings';

export const SCORE_PARTS = ['protein', 'workout', 'dsa', 'habits', 'tasks'] as const;
export type ScorePart = (typeof SCORE_PARTS)[number];

export const PART_MODULE: Record<ScorePart, ModuleKey> = {
  protein: 'protein',
  workout: 'gym',
  dsa: 'dsa',
  habits: 'habits',
  tasks: 'deadlines',
};

export const MAX_WEIGHT = 100;
const weight = z.number().int().min(0).max(MAX_WEIGHT);
export const scoreWeightsSchema = z.object({
  protein: weight,
  workout: weight,
  dsa: weight,
  habits: weight,
  tasks: weight,
});
export type ScoreWeights = z.infer<typeof scoreWeightsSchema>;

export const scoreWeightDefaults: ScoreWeights = {
  protein: 25,
  workout: 25,
  dsa: 20,
  habits: 20,
  tasks: 10,
};

/** `done` out of `of`, in the part's own unit (grams, problems, habits…). */
export type Amount = { done: number; of: number };
/** pct: 0–100, capped. share: this part's percentage of the day's whole score. */
export type PartScore = Amount & { pct: number; share: number };
export type ScoreParts = Record<ScorePart, PartScore | null>;
export type DayScore = { score: number | null; parts: ScoreParts };

export const EMPTY_SCORE: DayScore = {
  score: null,
  parts: { protein: null, workout: null, dsa: null, habits: null, tasks: null },
};

/** The parts whose module is on. */
export const enabledParts = (modules: Modules): ScorePart[] =>
  SCORE_PARTS.filter((k) => modules[PART_MODULE[k]]);

/** With every part that is on at weight 0 nothing would score, so the defaults stand in. */
export function usableWeights(w: ScoreWeights, modules: Modules): ScoreWeights {
  const parts = enabledParts(modules);
  return parts.length && parts.every((k) => w[k] === 0) ? scoreWeightDefaults : w;
}

export function dayScore(
  amounts: Record<ScorePart, Amount | null>,
  weights: ScoreWeights,
  modules: Modules,
): DayScore {
  const w = usableWeights(weights, modules);
  const live = enabledParts(modules).flatMap((key) => {
    const a = amounts[key];
    return a && a.of > 0 && w[key] > 0
      ? [{ key, a, w: w[key], ratio: Math.min(1, Math.max(0, a.done / a.of)) }]
      : [];
  });
  if (!live.length) return EMPTY_SCORE;
  const total = live.reduce((t, p) => t + p.w, 0);
  const parts = { ...EMPTY_SCORE.parts };
  for (const p of live)
    parts[p.key] = {
      ...p.a,
      pct: Math.round(p.ratio * 100),
      share: Math.round((p.w / total) * 100),
    };
  return {
    score: Math.round((live.reduce((t, p) => t + p.w * p.ratio, 0) * 100) / total),
    parts,
  };
}

// ─── the parts of one day ────────────────────────────────────────────────────────────────────────

/**
 * A finished workout always counts. Without one the day counts only if a session was planned: rest
 * and recovery days drop out, a skipped session doesn't. What a rotation had planned on a past day
 * is unknown (it moves with the sessions), so that drops out too.
 */
// shortcut: overrides older than 14 days are pruned (schedule.ts), so an old day the user marked as
// rest is judged by the fixed schedule; keep them longer if the score of old days gets its own screen.
export function workoutAmount(o: {
  day: DayKey;
  today: DayKey;
  done: boolean;
  program: (Program & { startedDay: DayKey | null }) | null;
  overrides: Overrides;
}): Amount | null {
  const { day, today, program } = o;
  if (o.done) return { done: 1, of: 1 };
  if (!program || (program.startedDay && day < program.startedDay)) return null;
  if (program.mode === 'rotation' && day < today) return null;
  const plan = planFor(program, o.overrides, day, today);
  const planned = plan.kind === 'skipped' || (plan.kind === 'day' && plan.day.kind === 'workout');
  return planned ? { done: 0, of: 1 } : null;
}

/** Solved that day against the pace the day started with; null once done or past the target date. */
export function dsaAmount(o: {
  day: DayKey;
  /** first solves per day, the whole history */
  solvedPerDay: ReadonlyMap<DayKey, number>;
  solvedBefore: number;
  target: number;
  targetDay: DayKey;
}): Amount | null {
  if (o.day > o.targetDay) return null;
  let morning = o.solvedBefore;
  for (const [d, n] of o.solvedPerDay) if (d < o.day) morning += n;
  const { todayTarget } = pace({
    solved: morning,
    solvedToday: 0,
    target: o.target,
    startDay: o.day,
    startSolved: morning,
    targetDay: o.targetDay,
    today: o.day,
  });
  return todayTarget > 0 ? { done: o.solvedPerDay.get(o.day) ?? 0, of: todayTarget } : null;
}

/**
 * Did `day` count for this habit, and was it done? Null when it didn't count. Days add up to what
 * `habitStats` expects: ticks from before the habit existed count, the gaps around them don't, and
 * an X-times-a-week habit counts exactly X times. Its day off is a miss only once the rest of the
 * week has no room for days off, and never in the week it was created part-way through.
 */
export function habitOutcome(h: HabitLite, day: DayKey): boolean | null {
  const { schedule } = h;
  const created = dayKey(h.createdAt);
  if (schedule.kind !== 'times_per_week') {
    if (schedule.kind === 'weekdays' && !schedule.days.includes(isoWeekday(day))) return null;
    return isDone(h, day) || (day < created ? null : false);
  }
  const week = weekOf(day);
  const missing = schedule.times - week.filter((d) => d < day && isDone(h, d)).length;
  if (missing <= 0) return null;
  if (isDone(h, day)) return true;
  const daysLeft = 8 - isoWeekday(day);
  return week[0] >= created && daysLeft <= missing ? false : null;
}

export type ScoredHabit = HabitLite & { archived: boolean; lastLogged: DayKey | null };

/**
 * Habits done on `day`, out of the ones that counted. Archiving a habit doesn't rewrite the past:
 * it still counts on past days up to its last logged one, but not today.
 */
export function habitsAmount(habits: readonly ScoredHabit[], day: DayKey, today: DayKey): Amount {
  const counted = habits
    .filter((h) => !h.archived || (day < today && h.lastLogged !== null && day <= h.lastLogged))
    .flatMap((h) => habitOutcome(h, day) ?? []);
  return { done: counted.filter(Boolean).length, of: counted.length };
}

/** Tasks due on `day` that were finished by the end of it (finishing late doesn't repair the day). */
export function tasksAmount(
  tasks: readonly { dueDay: DayKey | null; completedAt: number | null }[],
  day: DayKey,
): Amount {
  const due = tasks.filter((t) => t.dueDay === day);
  const inTime = due.filter((t) => t.completedAt !== null && dayKey(t.completedAt) <= day);
  return { done: inTime.length, of: due.length };
}
