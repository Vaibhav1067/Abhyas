/**
 * Insights (spec §7.8): week against week, and 30/90-day trends. Pure: no React, no DB.
 * Every range is inclusive. Today is still running, so nothing here lets it drag a number down.
 */
import { addDays, type DayKey, daysBetween, weekStart } from '@/utils/dates';

import { type Amount, habitsAmount, type ScoredHabit } from './dayscore';
import { isDayKey } from './goals';
import type { ModuleKey, Modules } from './settings';

/** protein: average g per logged day · volume: kg · habits: % done · focus: minutes · others: count */
export const METRICS = ['protein', 'workouts', 'volume', 'solved', 'habits', 'focus'] as const;
export type Metric = (typeof METRICS)[number];

/** Totals per day; a day without data has no entry. */
export type DailyData = {
  protein: ReadonlyMap<DayKey, number>;
  workouts: ReadonlyMap<DayKey, number>;
  volume: ReadonlyMap<DayKey, number>;
  solved: ReadonlyMap<DayKey, number>;
  habits: ReadonlyMap<DayKey, Amount>;
  focus: ReadonlyMap<DayKey, number>;
};

export type Range = { from: DayKey; to: DayKey };

const MODULE_OF: Record<Exclude<Metric, 'focus'>, ModuleKey> = {
  protein: 'protein',
  workouts: 'gym',
  volume: 'gym',
  solved: 'dsa',
  habits: 'habits',
};

/** The metrics of the modules that are on. Focus has no module of its own: it lives in Plan. */
export const visibleMetrics = (m: Modules): Metric[] =>
  METRICS.filter((k) => (k === 'focus' ? m.habits || m.deadlines : m[MODULE_OF[k]]));

export const daysIn = ({ from, to }: Range): DayKey[] =>
  Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));

/** Habits done and due per day. Today a habit that isn't done yet isn't a miss: it doesn't count. */
export function habitsPerDay(
  habits: readonly ScoredHabit[],
  range: Range,
  today: DayKey,
): Map<DayKey, Amount> {
  const out = new Map<DayKey, Amount>();
  for (const day of daysIn(range)) {
    if (day > today) break;
    const { done, of } = habitsAmount(habits, day, today);
    const counted = day === today ? done : of;
    if (counted) out.set(day, { done, of: counted });
  }
  return out;
}

/** One metric over a range. Null = nothing to average (a gap); a sum without entries is 0. */
export function metricOver(
  data: DailyData,
  key: Metric,
  range: Range,
  today: DayKey,
): number | null {
  const days = daysIn(range);
  if (key === 'habits') {
    const due = days.flatMap((d) => data.habits.get(d) ?? []);
    const of = due.reduce((t, a) => t + a.of, 0);
    return of ? (due.reduce((t, a) => t + a.done, 0) / of) * 100 : null;
  }
  if (key === 'protein') {
    // today's meals aren't all in yet
    const logged = days.filter((d) => d < today).flatMap((d) => data.protein.get(d) ?? []);
    return logged.length ? logged.reduce((t, g) => t + g, 0) / logged.length : null;
  }
  return days.reduce((t, d) => t + (data[key].get(d) ?? 0), 0);
}

// ─── week against week ───────────────────────────────────────────────────────────────────────────

/** The two spans to compare. A running week is held against the same weekdays of the week before. */
export function weekSpans(
  week: DayKey,
  today: DayKey,
): { now: Range; before: Range; partial: boolean } {
  const sunday = addDays(week, 6);
  const to = sunday < today ? sunday : today;
  return {
    now: { from: week, to },
    before: { from: addDays(week, -7), to: addDays(to, -7) },
    partial: sunday >= today,
  };
}

export type MetricChange = {
  key: Metric;
  now: number | null;
  before: number | null;
};

/** `since` = the first day the app was in use: a week before that is unknown, not zero. */
export function compareWeek(
  data: DailyData,
  metrics: readonly Metric[],
  week: DayKey,
  today: DayKey,
  since: DayKey | null,
): MetricChange[] {
  const spans = weekSpans(week, today);
  const value = (key: Metric, r: Range) => {
    const v = metricOver(data, key, r, today);
    return v === 0 && (!since || r.to < since) ? null : v;
  };
  return metrics.map((key) => ({
    key,
    now: value(key, spans.now),
    before: value(key, spans.before),
  }));
}

/** The numbers kept with a saved review; a metric without data is left out. */
export const metricsSnapshot = (rows: readonly MetricChange[]): Record<string, number> =>
  Object.fromEntries(
    rows.flatMap((r) => (r.now === null ? [] : [[r.key, Math.round(r.now * 10) / 10]])),
  );

/** The Monday a `?week=` param means: any day of the week works; junk or the future = this week. */
export function reviewWeek(param: string | undefined, today: DayKey): DayKey {
  const current = weekStart(today);
  if (!param || !isDayKey(param)) return current;
  const week = weekStart(param);
  return week < current ? week : current;
}

// ─── trends ──────────────────────────────────────────────────────────────────────────────────────

export const TREND_RANGES = ['30', '90'] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

/** Oldest first: 30 single days, or 13 blocks of 7 days (≈ 90) ending today, so none is cut short. */
export function trendBuckets(range: TrendRange, today: DayKey): Range[] {
  const [count, size] = range === '30' ? [30, 1] : [13, 7];
  return Array.from({ length: count }, (_, i) => {
    const to = addDays(today, -(count - 1 - i) * size);
    return { from: addDays(to, 1 - size), to };
  });
}

/** One value per bucket; null = a gap. Today as a bucket of its own shows its protein so far. */
export const trendSeries = (
  data: DailyData,
  key: Metric,
  buckets: readonly Range[],
  today: DayKey,
): (number | null)[] =>
  buckets.map((b) =>
    key === 'protein' && b.from === today
      ? (data.protein.get(today) ?? null)
      : metricOver(data, key, b, today),
  );

/**
 * A series for a line chart, which can't draw gaps: empty ends are cut off and a gap in the middle
 * becomes the straight line between its neighbours. `start`/`end` index the first and last value.
 */
export function joinGaps(
  series: readonly (number | null)[],
): { start: number; end: number; values: number[] } | null {
  const known = series.flatMap((v, i) => (v === null ? [] : [{ i, v }]));
  if (!known.length) return null;
  const values: number[] = [];
  known.forEach(({ i, v }, k) => {
    const prev = known[k - 1];
    if (prev)
      for (let j = prev.i + 1; j < i; j++)
        values.push(prev.v + ((v - prev.v) * (j - prev.i)) / (i - prev.i));
    values.push(v);
  });
  return { start: known[0].i, end: known[known.length - 1].i, values };
}
