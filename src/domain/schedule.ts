/**
 * "Today is Back day" (spec §7.2.1 B): which split day falls on a date, and the quick controls
 * (swap, move to tomorrow, skip, rest) as per-day overrides. Pure; day keys are local YYYY-MM-DD.
 */
import { addDays, type DayKey, isoWeekday, parseDay, weekStart } from '@/utils/dates';

import type { DayKind, SplitMode } from './split';

export type PlanDay = {
  id: string;
  name: string;
  kind: DayKind;
  weekday: number | null;
  sortOrder: number;
};

/** A change to one date's plan: another split day, a rest, or a skip (rotation: moves on). */
export type Override = { kind: 'day'; programDayId: string } | { kind: 'rest' } | { kind: 'skip' };
export type Overrides = Record<DayKey, Override>;

export type Program = {
  mode: SplitMode;
  /** in sort order */
  days: readonly PlanDay[];
  /** rotation: index into days of the next session */
  rotationIndex: number;
};

export type Planned =
  | { kind: 'day'; day: PlanDay; moved: boolean }
  | { kind: 'rest'; day: PlanDay | null }
  | { kind: 'skipped'; day: PlanDay | null }
  | { kind: 'none' };

const byId = (p: Program, id: string) => p.days.find((d) => d.id === id) ?? null;

/** The split day the schedule itself puts on a date (before overrides). */
function basePlan(p: Program, date: DayKey, today: DayKey): PlanDay | null {
  if (!p.days.length) return null;
  if (p.mode === 'fixed_weekdays')
    return p.days.find((d) => d.weekday === isoWeekday(date)) ?? null;
  // a rotation only knows its next session; later dates are projected one session per day
  const ahead = Math.max(0, Math.round((+parseDay(date) - +parseDay(today)) / 86400000));
  const n = p.days.length;
  return p.days[(((p.rotationIndex + ahead) % n) + n) % n];
}

/** What is planned on a date, overrides applied. */
export function planFor(p: Program, overrides: Overrides, date: DayKey, today: DayKey): Planned {
  const base = basePlan(p, date, today);
  const o = overrides[date];
  if (o?.kind === 'rest') return { kind: 'rest', day: base };
  if (o?.kind === 'skip') return { kind: 'skipped', day: base };
  if (o?.kind === 'day') {
    const d = byId(p, o.programDayId);
    if (d)
      return d.kind === 'rest' ? { kind: 'rest', day: d } : { kind: 'day', day: d, moved: true };
  }
  if (!base) return { kind: 'none' };
  return base.kind === 'rest'
    ? { kind: 'rest', day: base }
    : { kind: 'day', day: base, moved: false };
}

/** Mon…Sun of the week containing `today`. */
export const weekDates = (today: DayKey): DayKey[] =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i));

/** Overrides older than this many days are dropped on every write. */
const KEEP_DAYS = 14;
export function pruneOverrides(o: Overrides, today: DayKey): Overrides {
  const from = addDays(today, -KEEP_DAYS);
  return Object.fromEntries(Object.entries(o).filter(([d]) => d >= from));
}

/**
 * Swap day: do `targetId` today. In a fixed week the swapped-out session takes the target's place
 * later this week, so nothing is lost ("the plan adjusts"); a rotation just jumps.
 */
export function swapToday(p: Program, o: Overrides, today: DayKey, targetId: string): Overrides {
  const target = byId(p, targetId);
  if (!target) return o;
  const next: Overrides = { ...o, [today]: { kind: 'day', programDayId: targetId } };
  const current = planFor(p, o, today, today);
  if (p.mode === 'fixed_weekdays' && target.weekday && current.kind === 'day') {
    const theirDate = weekDates(today)[target.weekday - 1];
    if (theirDate > today && !o[theirDate] && current.day.id !== targetId) {
      next[theirDate] = { kind: 'day', programDayId: current.day.id };
    }
  }
  return pruneOverrides(next, today);
}

/** Move today's session to tomorrow: today rests; in a fixed week tomorrow takes today's session. */
export function moveToTomorrow(p: Program, o: Overrides, today: DayKey): Overrides {
  const current = planFor(p, o, today, today);
  const next: Overrides = { ...o, [today]: { kind: 'rest' } };
  // a rotation keeps its place, so tomorrow already is this session
  if (p.mode === 'fixed_weekdays' && current.kind === 'day') {
    next[addDays(today, 1)] = { kind: 'day', programDayId: current.day.id };
  }
  return pruneOverrides(next, today);
}

export const markRest = (o: Overrides, today: DayKey): Overrides =>
  pruneOverrides({ ...o, [today]: { kind: 'rest' } }, today);

export const markSkipped = (o: Overrides, today: DayKey): Overrides =>
  pruneOverrides({ ...o, [today]: { kind: 'skip' } }, today);

/** Undo any of the above for today. */
export function clearToday(o: Overrides, today: DayKey): Overrides {
  const next = { ...o };
  delete next[today];
  return next;
}

export const nextRotationIndex = (index: number, length: number) =>
  length > 0 ? (index + 1) % length : 0;

/**
 * A rest day in a rotation has no session to log, so it passes by itself once a whole day has gone
 * by on it: it became current on `since` (often right after the previous workout), it is rested on
 * the day after, and the cycle moves on the day after that.
 */
export const rotationRestPassed = (since: DayKey | null, today: DayKey) =>
  since !== null && today > addDays(since, 1);

/** How far back a missed fixed-weekday session is still offered. */
const MISSED_LOOKBACK = 3;

/**
 * "Missed Back on Tuesday. Do it today?": the latest planned session in the last few days with no
 * workout, unless it was offered already, today is already done, or today already is that session.
 */
export function missedSession(
  p: Program,
  o: Overrides,
  today: DayKey,
  doneDays: ReadonlySet<DayKey>,
  handled: DayKey | null,
): { date: DayKey; day: PlanDay } | null {
  if (p.mode !== 'fixed_weekdays' || doneDays.has(today)) return null;
  const now = planFor(p, o, today, today);
  for (let i = 1; i <= MISSED_LOOKBACK; i++) {
    const date = addDays(today, -i);
    if (doneDays.has(date)) return null;
    const plan = planFor(p, o, date, today);
    // a day the user rested or skipped on purpose ends the search; a planned rest day doesn't
    if (plan.kind !== 'day' && o[date]) return null;
    if (plan.kind !== 'day') continue;
    if (date === handled || (now.kind === 'day' && now.day.id === plan.day.id)) return null;
    return { date, day: plan.day };
  }
  return null;
}
