/**
 * Focus timer (pomodoro). A running phase is stored as its start instant plus the time spent
 * paused, never as a countdown, so it survives the app being killed (spec §12). A phase that runs
 * out waits for the user: chaining on its own would log focus nobody did while the app was dead.
 * Pure: no React, no DB.
 */
import { z } from 'zod';

import { addDays, dayKey, type DayKey, weekStart } from '@/utils/dates';

const MIN = 60_000;

/** Allowed values, for the schema and the settings steppers. Lengths are in minutes. */
export const FOCUS_LIMITS = {
  focusMin: { min: 1, max: 180 },
  shortBreakMin: { min: 1, max: 60 },
  longBreakMin: { min: 1, max: 60 },
  /** a long break after this many full focus phases */
  longEvery: { min: 1, max: 12 },
} as const;

const within = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);

export const focusConfigSchema = z.object({
  focusMin: within(FOCUS_LIMITS.focusMin),
  shortBreakMin: within(FOCUS_LIMITS.shortBreakMin),
  longBreakMin: within(FOCUS_LIMITS.longBreakMin),
  longEvery: within(FOCUS_LIMITS.longEvery),
});
export type FocusConfig = z.infer<typeof focusConfigSchema>;

export const focusConfigDefaults: FocusConfig = {
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  longEvery: 4,
};

const focusLinkSchema = z.object({ kind: z.enum(['task', 'problem']), id: z.string() });
export type FocusLink = z.infer<typeof focusLinkSchema>;

export const focusStateSchema = z.object({
  /** becomes the saved row's id, so one phase can only ever be saved once */
  id: z.string(),
  phase: z.enum(['focus', 'short_break', 'long_break']),
  /** fixed at the start: editing the config never changes a running phase */
  lengthMin: z.number().int().min(1),
  startedAt: z.number(),
  pausedAt: z.number().nullable(),
  /** total of the pauses already ended */
  pausedMs: z.number().min(0),
  /** full focus phases since the last long break */
  rounds: z.number().int().min(0),
  link: focusLinkSchema.nullable(),
  /** the scheduled "phase is over" notification; pausing or moving on clears it */
  notificationId: z.string().nullable(),
});
export type FocusState = z.infer<typeof focusStateSchema>;
export type FocusPhase = FocusState['phase'];

const begin = (
  phase: FocusPhase,
  config: FocusConfig,
  now: number,
  id: string,
  link: FocusLink | null,
  rounds: number,
): FocusState => ({
  id,
  phase,
  lengthMin: {
    focus: config.focusMin,
    short_break: config.shortBreakMin,
    long_break: config.longBreakMin,
  }[phase],
  startedAt: now,
  pausedAt: null,
  pausedMs: 0,
  rounds,
  link,
  notificationId: null,
});

/** A new cycle, starting with focus. */
export const startFocus = (
  config: FocusConfig,
  now: number,
  id: string,
  link: FocusLink | null = null,
): FocusState => begin('focus', config, now, id, link, 0);

export type FocusView = {
  status: 'running' | 'paused' | 'done';
  elapsedMs: number;
  remainingMs: number;
  /** when the phase runs out (or ran out); unknown while paused */
  endsAt: number | null;
};

/** Where the phase stands at `now`, however long the app was away. */
export function focusView(s: FocusState, now: number): FocusView {
  const lengthMs = s.lengthMin * MIN;
  const ran = (s.pausedAt ?? now) - s.startedAt - s.pausedMs;
  const elapsedMs = Math.min(lengthMs, Math.max(0, ran)); // a clock set back never goes negative
  const status = elapsedMs >= lengthMs ? 'done' : s.pausedAt != null ? 'paused' : 'running';
  return {
    status,
    elapsedMs,
    remainingMs: lengthMs - elapsedMs,
    endsAt: status === 'paused' ? null : s.startedAt + s.pausedMs + lengthMs,
  };
}

/** No-op unless running: a phase that already ran out can't be paused. */
export const pauseFocus = (s: FocusState, now: number): FocusState =>
  focusView(s, now).status === 'running' ? { ...s, pausedAt: now, notificationId: null } : s;

export const resumeFocus = (s: FocusState, now: number): FocusState =>
  s.pausedAt == null
    ? s
    : { ...s, pausedAt: null, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt) };

/**
 * Starts the next phase at `now`: both "continue" after a phase ran out and "skip" before that.
 * Only a focus phase that ran its full length counts towards the long break.
 */
export function nextPhase(s: FocusState, config: FocusConfig, now: number, id: string): FocusState {
  if (s.phase !== 'focus')
    return begin('focus', config, now, id, s.link, s.phase === 'long_break' ? 0 : s.rounds);
  const rounds = s.rounds + (focusView(s, now).status === 'done' ? 1 : 0);
  const phase = rounds >= config.longEvery ? 'long_break' : 'short_break';
  return begin(phase, config, now, id, s.link, rounds);
}

export type FinishedSession = {
  id: string;
  /** the day it started, even if it ended after midnight */
  day: DayKey;
  startedAt: number;
  endedAt: number;
  minutes: number;
  link: FocusLink | null;
};

/**
 * What to save when a phase ran out, or is finished or skipped at `now`: whole focused minutes,
 * pauses excluded. Null for a break or under a minute.
 */
export function finishedSession(s: FocusState, now: number): FinishedSession | null {
  if (s.phase !== 'focus') return null;
  const { status, elapsedMs, endsAt } = focusView(s, now);
  const minutes = Math.floor(elapsedMs / MIN);
  if (minutes < 1) return null;
  return {
    id: s.id,
    day: dayKey(s.startedAt),
    startedAt: s.startedAt,
    endedAt: status === 'done' && endsAt != null ? endsAt : (s.pausedAt ?? now),
    minutes,
    link: s.link,
  };
}

// ─── totals ──────────────────────────────────────────────────────────────────────────────────────

/** Focused minutes per day; days without focus are absent. */
export function focusMinutesByDay(rows: { day: DayKey; minutes: number }[]): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  for (const r of rows) out.set(r.day, (out.get(r.day) ?? 0) + r.minutes);
  return out;
}

/** The Monday–Sunday week containing `day`, with zeros for empty days. */
export function focusWeek(
  byDay: Map<DayKey, number>,
  day: DayKey,
): { days: { day: DayKey; minutes: number }[]; total: number } {
  const monday = weekStart(day);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return { day: d, minutes: byDay.get(d) ?? 0 };
  });
  return { days, total: days.reduce((sum, d) => sum + d.minutes, 0) };
}
