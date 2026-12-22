/**
 * The DSA pace engine (spec §7.4): required/day, today's target, ahead/behind a linear plan, the
 * burn-up series, the streak and the heatmap. Pure: no React, no DB.
 */
import { addDays, type DayKey, daysBetween, weekStart } from '@/utils/dates';

export type PaceInput = {
  /** solved so far, including problems solved before the app */
  solved: number;
  /** of which first solved today */
  solvedToday: number;
  target: number;
  /** the plan runs from the start of `startDay` (solved = `startSolved`) to the end of `targetDay` */
  startDay: DayKey;
  startSolved: number;
  targetDay: DayKey;
  today: DayKey;
};

export type PaceStatus = 'done' | 'overdue' | 'ahead' | 'behind' | 'onTrack';

export type Pace = {
  remaining: number;
  /** days still available, today included; 0 once the target day has passed */
  daysLeft: number;
  /** (target − solved) / days left; once no days are left, everything remaining */
  perDay: number;
  /** ceil of the required rate as it stood this morning, so solving today doesn't move it */
  todayTarget: number;
  /** solved minus the plan line at the start of today */
  delta: number;
  status: PaceStatus;
};

/** The linear plan's value at the end of day `i` days after the start (−1 = before the start). */
function planAt(i: number, span: number, from: number, to: number): number {
  if (span <= 0) return to;
  return from + (to - from) * Math.min(1, Math.max(0, (i + 1) / span));
}

export function pace(p: PaceInput): Pace {
  const remaining = Math.max(0, p.target - p.solved);
  const daysLeft = Math.max(0, daysBetween(p.today, p.targetDay) + 1);
  const perDay = daysLeft > 0 ? remaining / daysLeft : remaining;
  const morningRemaining = Math.max(0, p.target - (p.solved - p.solvedToday));
  const todayTarget = remaining === 0 ? 0 : Math.ceil(morningRemaining / Math.max(1, daysLeft));

  const span = daysBetween(p.startDay, p.targetDay) + 1;
  const planned = planAt(daysBetween(p.startDay, p.today) - 1, span, p.startSolved, p.target);
  const delta = p.solved - Math.round(planned);

  const status: PaceStatus =
    remaining === 0
      ? 'done'
      : daysLeft === 0
        ? 'overdue'
        : delta > 0
          ? 'ahead'
          : delta < 0
            ? 'behind'
            : 'onTrack';
  return { remaining, daysLeft, perDay, todayTarget, delta, status };
}

/**
 * How many problems to ask for today. Past the target date `todayTarget` is everything left, which
 * is no daily target: one problem is.
 */
export const dailyAsk = (p: Pick<Pace, 'status' | 'todayTarget'>): number =>
  p.status === 'overdue' ? 1 : p.todayTarget;

/** Most points a burn-up line gets; longer plans are sampled every few days. */
const MAX_POINTS = 90;

/**
 * Burn-up chart: cumulative solved (start → today) against the linear plan (start → target day),
 * on the same day axis so the plan line runs past the actual one.
 */
export function burnUp(
  p: Omit<PaceInput, 'solved' | 'solvedToday'>,
  solvedPerDay: Map<DayKey, number>,
): { actual: number[]; plan: number[] } {
  const end = p.targetDay > p.today ? p.targetDay : p.today;
  const span = daysBetween(p.startDay, end) + 1;
  if (span <= 0) return { actual: [], plan: [] };
  const step = Math.ceil(span / MAX_POINTS);
  const planSpan = daysBetween(p.startDay, p.targetDay) + 1;

  // solves logged for days before the plan started count from day one
  let running = p.startSolved;
  for (const [d, n] of solvedPerDay) if (d < p.startDay) running += n;

  const actual: number[] = [];
  const plan: number[] = [];
  const todayIndex = daysBetween(p.startDay, p.today);
  for (let i = 0; i < span; i++) {
    running += solvedPerDay.get(addDays(p.startDay, i)) ?? 0;
    const last = i === span - 1;
    if (i % step !== 0 && !last && i !== todayIndex) continue;
    plan.push(Math.round(planAt(i, planSpan, p.startSolved, p.target) * 10) / 10);
    if (i <= todayIndex) actual.push(running);
  }
  return { actual, plan };
}

/**
 * Days in a row with at least one logged problem, ending today, or yesterday while today is still
 * open (the streak isn't lost until a whole day passes).
 */
export function dsaStreak(days: Set<DayKey>, today: DayKey): number {
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/**
 * Heatmap levels (0–4, logs per day capped at 4) for the last `weeks` weeks, Monday-aligned
 * columns, ending today.
 */
export function heatLevels(perDay: Map<DayKey, number>, today: DayKey, weeks = 15): number[] {
  const start = addDays(weekStart(today), -(weeks - 1) * 7);
  const n = daysBetween(start, today) + 1;
  return Array.from({ length: n }, (_, i) => Math.min(4, perDay.get(addDays(start, i)) ?? 0));
}
