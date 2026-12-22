/**
 * Habit logic (spec §7.5): when a habit is due, done vs target, streaks with freeze days, completion,
 * the heatmap and the form's checks. Pure: no React, no DB.
 */
import type { HabitSchedule } from '@/db/schema/plan';
import { addDays, dayKey, type DayKey, isoWeekday, weekStart } from '@/utils/dates';

import { heatLevels } from './pace';

export const HABIT_TYPES = ['yes_no', 'count', 'duration'] as const;
export type HabitType = (typeof HABIT_TYPES)[number];

export const FREEZES_PER_MONTH = 2;

// shortcut: past days are judged by the habit's current type, target and schedule; snapshot them per
// log if editing a habit must not re-grade its history.
export type HabitLite = {
  type: HabitType;
  /** times (count) or minutes (duration); unused for yes/no */
  targetCount: number | null;
  schedule: HabitSchedule;
  createdAt: number;
  /** logged value per day; no entry = nothing logged */
  values: ReadonlyMap<DayKey, number>;
};

export const habitTarget = (h: Pick<HabitLite, 'type' | 'targetCount'>) =>
  h.type === 'yes_no' ? 1 : (h.targetCount ?? 1);

export const isDone = (h: HabitLite, day: DayKey) => (h.values.get(day) ?? 0) >= habitTarget(h);

/** Monday to Sunday of the week containing `day`. */
export const weekOf = (day: DayKey) =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i));

const onSchedule = (s: HabitSchedule, day: DayKey) =>
  s.kind !== 'weekdays' || s.days.includes(isoWeekday(day));

/** Days of `day`'s month for a Monday-first grid, with a null for each blank before the 1st. */
export function monthGrid(day: DayKey): (DayKey | null)[] {
  const first = `${day.slice(0, 7)}-01`;
  const out: (DayKey | null)[] = Array.from({ length: isoWeekday(first) - 1 }, () => null);
  for (let d = first; d.slice(0, 7) === day.slice(0, 7); d = addDays(d, 1)) out.push(d);
  return out;
}

const COUNT_STEPS = [10_000, 1000, 500, 100, 50, 10, 5, 1];

/** What one tap adds: 1 for yes/no, about a tenth of a count, about a quarter of the minutes. */
export function habitStep(h: Pick<HabitLite, 'type' | 'targetCount'>): number {
  const target = habitTarget(h);
  if (h.type === 'duration') return Math.min(target, Math.max(5, Math.round(target / 20) * 5));
  return COUNT_STEPS.find((s) => s <= target / 10) ?? 1;
}

/** Due on `day`? An X-times-a-week habit is due until earlier days of that week have met the target. */
export function isDue(h: HabitLite, day: DayKey): boolean {
  if (day < dayKey(h.createdAt)) return false;
  if (h.schedule.kind !== 'times_per_week') return onSchedule(h.schedule, day);
  return weekOf(day).filter((d) => d < day && isDone(h, d)).length < h.schedule.times;
}

export type HabitStats = {
  /** done days in a row, or weeks that met the target for `times_per_week`; freezes keep it but don't add */
  current: number;
  best: number;
  /** days covered by an automatic freeze */
  frozen: Set<DayKey>;
  /** the last day (or week) that was due needed a freeze, and nothing was done since */
  held: boolean;
  /** 0–100 over the last 30 days (weeks ending in them for `times_per_week`); null = nothing due yet */
  completion: number | null;
};

/**
 * Streaks and completion as of `today`.
 *
 * Freezes are derived here on every read, never stored (`habit_logs.is_freeze` stays false): ticking
 * a past day then hands its freeze back, and un-ticking one spends it, with nothing to repair.
 * They go oldest miss first, only while a streak is running. A week that falls short needs one freeze
 * per missing time, taken from its last undone days, or it gets none and the streak ends.
 * A frozen day still counts as missed in `completion`.
 */
export function habitStats(
  h: HabitLite,
  today: DayKey,
  freezesPerMonth = FREEZES_PER_MONTH,
): HabitStats {
  const created = dayKey(h.createdAt);
  const weekly = h.schedule.kind === 'times_per_week';
  const need = h.schedule.kind === 'times_per_week' ? h.schedule.times : 1;
  const windowStart = addDays(today, -29);

  // back-dated ticks from before the habit existed count, the gaps around them don't
  let day = created;
  for (const d of h.values.keys()) if (d < day && isDone(h, d)) day = d;
  if (weekly) day = weekStart(day);

  const frozen = new Set<DayKey>();
  const used = new Map<string, number>();
  const freeze = (undone: DayKey[], count: number): boolean => {
    const left = new Map(used);
    const picked: DayKey[] = [];
    for (const d of undone) {
      const month = d.slice(0, 7);
      const n = left.get(month) ?? 0;
      if (picked.length === count || n >= freezesPerMonth) continue;
      left.set(month, n + 1);
      picked.push(d);
    }
    if (picked.length < count) return false;
    for (const d of picked) {
      frozen.add(d);
      used.set(d.slice(0, 7), left.get(d.slice(0, 7)) ?? 0);
    }
    return true;
  };

  let current = 0;
  let best = 0;
  let held = false;
  let got = 0;
  let expected = 0;
  // one period = a scheduled day, or a whole week for times_per_week
  for (; day <= today; day = addDays(day, weekly ? 7 : 1)) {
    if (!onSchedule(h.schedule, day)) continue;
    const days = weekly ? weekOf(day) : [day];
    const last = days[days.length - 1];
    const done = Math.min(need, days.filter((d) => d <= today && isDone(h, d)).length);
    // still running, or (partly) before the habit existed: can be met, can't be missed
    const excused = last >= today || day < created;

    if (last >= windowStart) {
      got += done;
      expected += excused ? done : need;
    }
    if (done === need) {
      best = Math.max(best, ++current);
      held = false;
    } else if (!excused && current > 0) {
      const undone = days.filter((d) => !isDone(h, d)).reverse();
      held = freeze(undone, need - done);
      if (!held) current = 0;
    }
  }
  return {
    current,
    best,
    frozen,
    held,
    completion: expected ? Math.round((got / expected) * 100) : null,
  };
}

/** Heatmap levels in the same Monday-aligned layout as `heatLevels`: 4 = target met, 1–3 = partly. */
export function habitHeat(h: HabitLite, today: DayKey, weeks?: number): number[] {
  const target = habitTarget(h);
  const levels = new Map<DayKey, number>();
  for (const [d, v] of h.values)
    levels.set(d, v >= target ? 4 : Math.min(3, Math.ceil((v / target) * 4)));
  return heatLevels(levels, today, weeks);
}

// ─── habit form ──────────────────────────────────────────────────────────────────────────────────

export const MAX_HABIT_NAME = 60;
/** Most a day can hold: count (room for steps) and minutes. */
export const MAX_HABIT_TARGET = { count: 100_000, duration: 1440 } as const;

export type HabitInput = {
  name: string;
  icon: string | null;
  tone: string | null;
  type: HabitType;
  targetCount: number | null;
  schedule: HabitSchedule;
  /** local `HH:mm`; null = no reminder */
  reminderTime: string | null;
  isHabitOfWeek: boolean;
};

export type HabitProblem = 'name' | 'target' | 'schedule' | 'reminder';

const intIn = (n: number | null, min: number, max: number) =>
  n !== null && Number.isInteger(n) && n >= min && n <= max;

/** What stops a habit from saving, or null. */
export function habitProblem(v: HabitInput): HabitProblem | null {
  const name = v.name.trim();
  if (!name || name.length > MAX_HABIT_NAME) return 'name';
  if (v.type !== 'yes_no' && !intIn(v.targetCount, 1, MAX_HABIT_TARGET[v.type])) return 'target';
  const s = v.schedule;
  if (s.kind === 'weekdays' && !(s.days.length && s.days.every((d) => intIn(d, 1, 7))))
    return 'schedule';
  if (s.kind === 'times_per_week' && !intIn(s.times, 1, 7)) return 'schedule';
  if (v.reminderTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.reminderTime))
    return 'reminder';
  return null;
}
