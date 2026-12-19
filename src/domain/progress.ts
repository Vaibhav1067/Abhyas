/** Progress maths for Train history: sessions per exercise, moving averages, attendance, deload. Pure. */
import { addDays, type DayKey, parseDay, weekStart } from '@/utils/dates';

import { e1rm, isWorkingDone, setLoad, type SetLike, volume } from './lifting';

export type SessionPoint = {
  workoutId: string;
  day: DayKey;
  /** best Epley e1RM of the session's working sets (0 if none) */
  bestE1rm: number;
  /** the heaviest working set (ties: more reps) */
  bestSet: { load: number; reps: number } | null;
  volumeKg: number;
};

/**
 * One point per session for one exercise, oldest first. Rows arrive as sets tagged with their
 * workout, in any order.
 */
export function exerciseSessions(
  rows: readonly (SetLike & { workoutId: string; day: DayKey; startedAt: number })[],
  type: string,
): SessionPoint[] {
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.workoutId, [...(by.get(r.workoutId) ?? []), r]);
  return [...by.values()]
    .sort((a, b) => a[0].startedAt - b[0].startedAt)
    .map((sets) => {
      const working = sets.filter(isWorkingDone);
      let bestSet: SessionPoint['bestSet'] = null;
      for (const s of working) {
        const load = setLoad(s, type);
        const reps = s.reps ?? 0;
        if (!bestSet || load > bestSet.load || (load === bestSet.load && reps > bestSet.reps)) {
          bestSet = { load, reps };
        }
      }
      return {
        workoutId: sets[0].workoutId,
        day: sets[0].day,
        bestE1rm:
          type === 'weight_reps'
            ? Math.round(
                Math.max(0, ...working.map((s) => e1rm(setLoad(s, type), s.reps ?? 0))) * 10,
              ) / 10
            : 0,
        bestSet,
        volumeKg: volume(sets, type),
      };
    })
    .filter((p) => p.bestSet !== null);
}

/**
 * Trailing 7-day moving average of body weight, one point per logged day: the mean of the latest
 * entry of each day in the 7 calendar days ending on it (gaps just mean fewer days in the mean).
 */
export function movingAverage(
  entries: readonly { day: DayKey; weightKg: number; at: number }[],
  windowDays = 7,
): { day: DayKey; avg: number; weightKg: number }[] {
  const latest = new Map<DayKey, { w: number; at: number }>();
  for (const e of entries) {
    const cur = latest.get(e.day);
    if (!cur || e.at > cur.at) latest.set(e.day, { w: e.weightKg, at: e.at });
  }
  const days = [...latest.keys()].sort();
  return days.map((day) => {
    const from = addDays(day, -(windowDays - 1));
    const inWindow = days.filter((d) => d >= from && d <= day).map((d) => latest.get(d)!.w);
    const avg = inWindow.reduce((t, w) => t + w, 0) / inWindow.length;
    return { day, avg: Math.round(avg * 100) / 100, weightKg: latest.get(day)!.w };
  });
}

/** Heatmap levels (0 or 4) for every day from `from` to `to`, oldest first. */
export function attendanceLevels(
  doneDays: ReadonlySet<DayKey>,
  from: DayKey,
  to: DayKey,
): number[] {
  const out: number[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(doneDays.has(d) ? 4 : 0);
  return out;
}

/**
 * Deload week (spec §7.2.1 A): weeks count from the Monday of the program's start; with "every
 * N weeks", weeks N, 2N, … are deloads. Off for null / < 2 or before the program started.
 */
export function isDeloadWeek(startedDay: DayKey | null, everyWeeks: number | null, today: DayKey) {
  if (!startedDay || !everyWeeks || everyWeeks < 2 || today < startedDay) return false;
  const weeks = Math.round(
    (+parseDay(weekStart(today)) - +parseDay(weekStart(startedDay))) / (7 * 86400000),
  );
  return (weeks + 1) % everyWeeks === 0;
}

/** Deload targets: −10 % weight rounded down to the step, and a third fewer sets (at least 1). */
export function deload(weightKg: number | null, sets: number, step: number) {
  return {
    weightKg:
      weightKg === null
        ? null
        : Math.round(Math.floor((weightKg * 0.9) / step + 1e-9) * step * 100) / 100,
    sets: Math.max(1, Math.round((sets * 2) / 3)),
  };
}

/** First day of the month containing `day`. */
export const monthStart = (day: DayKey): DayKey => `${day.slice(0, 7)}-01`;

type DoneSet = SetLike & {
  workoutId: string;
  day: DayKey;
  startedAt: number;
  programDayId: string | null;
  primaryMuscle: string;
  type: string;
  isPr: boolean;
};

/** Working sets per muscle group (spec §7.2 weekly volume), for the days given. */
export function groupSets(
  rows: readonly DoneSet[],
  from: DayKey,
  to: DayKey,
  groupOf: (muscle: string) => string | null,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (r.day < from || r.day > to || !isWorkingDone(r)) continue;
    const g = groupOf(r.primaryMuscle);
    if (g) out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Total volume of each of the last `n` sessions of one split day, oldest first. */
export function dayVolumes(rows: readonly DoneSet[], programDayId: string, n = 8) {
  const by = new Map<string, { day: DayKey; startedAt: number; volumeKg: number }>();
  for (const r of rows) {
    if (r.programDayId !== programDayId) continue;
    const cur = by.get(r.workoutId) ?? { day: r.day, startedAt: r.startedAt, volumeKg: 0 };
    cur.volumeKg += volume([r], r.type);
    by.set(r.workoutId, cur);
  }
  return [...by.values()].sort((a, b) => a.startedAt - b.startedAt).slice(-n);
}

/** Record sets logged on or after `from` (a set beating several records counts once). */
export const prCount = (rows: readonly DoneSet[], from: DayKey) =>
  rows.filter((r) => r.day >= from && r.isPr && r.completed).length;
