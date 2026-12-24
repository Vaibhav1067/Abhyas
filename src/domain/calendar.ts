/**
 * The month calendar on Plan: what each day was made of, what is coming, and which sheets of the
 * calendar are on the ring while a page turns. Pure: no React, no DB.
 */
import { addDays, dayKey, type DayKey, weekStart } from '@/utils/dates';

import { type Amount, dsaAmount, habitsAmount, type ScoredHabit, workoutAmount } from './dayscore';
import { proteinMet, wholeGrams } from './fuel';
import type { DailyTargets } from './goals';
import { type Overrides, planFor, type PlanDay, type Program } from './schedule';
import type { ModuleKey, Modules } from './settings';
import { compareTasks, EXAM_CATEGORY_ID, type TaskLite, todayView } from './tasks';

// ─── months ──────────────────────────────────────────────────────────────────────────────────────

/** `YYYY-MM`; sorts like a day key. */
export type MonthKey = string;

export const monthOf = (day: DayKey): MonthKey => day.slice(0, 7);
export const firstDay = (month: MonthKey): DayKey => `${month}-01`;

/** 0 = January of year 0, so months can be subtracted. */
const monthIndex = (month: MonthKey) => {
  const [y, m] = month.split('-').map(Number);
  return y * 12 + m - 1;
};
export const monthsBetween = (a: MonthKey, b: MonthKey) => monthIndex(b) - monthIndex(a);

export function addMonths(month: MonthKey, n: number): MonthKey {
  const i = monthIndex(month) + n;
  return `${String(Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export const lastDay = (month: MonthKey): DayKey => addDays(firstDay(addMonths(month, 1)), -1);

/** Always six Monday-first weeks, the neighbouring months' days included, so no month is taller. */
export const PAGE_WEEKS = 6;
export function pageDays(month: MonthKey): DayKey[] {
  const start = weekStart(firstDay(month));
  return Array.from({ length: PAGE_WEEKS * 7 }, (_, i) => addDays(start, i));
}

const daysOf = (month: MonthKey): DayKey[] => pageDays(month).filter((d) => monthOf(d) === month);

// ─── one day ─────────────────────────────────────────────────────────────────────────────────────

/** The parts of a day in their fixed places: the first two share the top row, the rest the bottom. */
export const DAY_PARTS = ['workout', 'protein', 'dsa', 'habits'] as const;
export type DayPart = (typeof DAY_PARTS)[number];
const ROWS: readonly (readonly DayPart[])[] = [
  ['workout', 'protein'],
  ['dsa', 'habits'],
];
const MODULE_OF: Record<DayPart, ModuleKey> = {
  workout: 'gym',
  protein: 'protein',
  dsa: 'dsa',
  habits: 'habits',
};

/** Done or not; a part the day didn't ask for (rest day, nothing due, module off) is left out. */
export type DayParts = Partial<Record<DayPart, boolean>>;

/**
 * Its rows of squares. A part keeps its place, so a square means the same everywhere; where one is
 * left out its neighbour takes the room.
 */
export const bentoRows = (parts: DayParts): DayPart[][] =>
  ROWS.map((row) => row.filter((p) => parts[p] !== undefined)).filter((row) => row.length > 0);

export type CalendarSession = { id: string; name: string | null; minutes: number };
export type CalendarSolve = { logId: string; title: string };

/** Everything the calendar reads, by day. Finished workouts and first solves only. */
export type CalendarData<T extends TaskLite = TaskLite> = {
  today: DayKey;
  modules: Modules;
  /** the goals as they were on a day */
  goalsOn: (day: DayKey) => DailyTargets;
  protein: ReadonlyMap<DayKey, number>;
  sessions: ReadonlyMap<DayKey, readonly CalendarSession[]>;
  solves: ReadonlyMap<DayKey, readonly CalendarSolve[]>;
  solvedPerDay: ReadonlyMap<DayKey, number>;
  solvedBefore: number;
  dsaTargetDay: DayKey;
  habits: readonly ScoredHabit[];
  program: (Program & { startedDay: DayKey | null }) | null;
  overrides: Overrides;
  tasks: readonly T[];
};

const met = (a: Amount | null) => (a && a.of > 0 ? a.done >= a.of : undefined);

function partOf(data: CalendarData, part: DayPart, day: DayKey): boolean | undefined {
  const { today } = data;
  if (!data.modules[MODULE_OF[part]]) return undefined;
  switch (part) {
    case 'workout':
      return met(
        workoutAmount({
          day,
          today,
          done: data.sessions.has(day),
          program: data.program,
          overrides: data.overrides,
        }),
      );
    case 'protein':
      return proteinMet(data.protein.get(day) ?? 0, data.goalsOn(day).proteinGoalG);
    case 'dsa': {
      const asked = dsaAmount({
        day,
        solvedPerDay: data.solvedPerDay,
        solvedBefore: data.solvedBefore,
        target: data.goalsOn(day).dsaTarget,
        targetDay: data.dsaTargetDay,
      });
      // past the target a day asks for nothing, but a problem solved is still worth its square
      return met(asked) ?? (data.solvedPerDay.has(day) || undefined);
    }
    case 'habits':
      return met(habitsAmount(data.habits, day, today));
  }
}

export function dayParts(data: CalendarData, day: DayKey): DayParts {
  const out: DayParts = {};
  for (const part of DAY_PARTS) {
    const done = partOf(data, part, day);
    if (done !== undefined) out[part] = done;
  }
  return out;
}

export type DayMark<T extends TaskLite = TaskLite> = {
  day: DayKey;
  /** today and before; empty for coming days */
  parts: DayParts;
  /** at least one part done */
  some: boolean;
  full: boolean;
  /** open tasks due, today and later */
  due: number;
  /** the exam or deadline a coming day wears as a sticker */
  sticker: T | null;
  /** the split's session on a coming day */
  planned: PlanDay | null;
};

/** The split's session on a day, recovery included; null when it rests, was skipped or has no plan. */
export function plannedOn(data: CalendarData, day: DayKey): PlanDay | null {
  if (!data.modules.gym || !data.program) return null;
  const plan = planFor(data.program, data.overrides, day, data.today);
  return plan.kind === 'day' ? plan.day : null;
}

/** What each day of a month shows. */
export function monthMarks<T extends TaskLite>(
  data: CalendarData<T>,
  month: MonthKey,
): Map<DayKey, DayMark<T>> {
  const due = new Map<DayKey, T[]>();
  if (data.modules.deadlines) {
    for (const t of data.tasks) {
      if (!t.dueDay || t.completedAt !== null || monthOf(t.dueDay) !== month) continue;
      const list = due.get(t.dueDay);
      if (list) list.push(t);
      else due.set(t.dueDay, [t]);
    }
  }
  return new Map(
    daysOf(month).map((day) => {
      const past = day <= data.today;
      const parts = past ? dayParts(data, day) : {};
      const done = Object.values(parts);
      const tasks = day >= data.today ? (due.get(day) ?? []).sort(compareTasks) : [];
      const planned = past ? null : plannedOn(data, day);
      const mark: DayMark<T> = {
        day,
        parts,
        some: done.includes(true),
        full: done.length > 0 && !done.includes(false),
        due: tasks.length,
        sticker: past
          ? null
          : (tasks.find((t) => t.categoryId === EXAM_CATEGORY_ID) ??
            tasks.find((t) => t.isDeadline) ??
            null),
        planned: planned?.kind === 'workout' ? planned : null,
      };
      return [day, mark];
    }),
  );
}

export type MonthCount = { kind: 'full' | 'due' | 'planned'; n: number };

/** The big number: full days up to this month, what a coming one holds. */
export function monthCount(
  marks: ReadonlyMap<DayKey, DayMark>,
  month: MonthKey,
  { today, modules }: Pick<CalendarData, 'today' | 'modules'>,
): MonthCount {
  const all = [...marks.values()];
  const tracked = DAY_PARTS.some((p) => modules[MODULE_OF[p]]);
  if (month <= monthOf(today) && tracked)
    return { kind: 'full', n: all.filter((m) => m.full).length };
  if (modules.deadlines) return { kind: 'due', n: all.reduce((n, m) => n + m.due, 0) };
  return { kind: 'planned', n: all.filter((m) => m.planned).length };
}

/**
 * The day a month opens on: today, else the first day with something due, else the last one with
 * something done; a month without either opens on its first (or, once past, its last) day.
 */
export function openingDay(
  marks: ReadonlyMap<DayKey, DayMark>,
  month: MonthKey,
  today: DayKey,
): DayKey {
  if (month === monthOf(today)) return today;
  const all = [...marks.values()];
  if (month > monthOf(today)) return all.find((m) => m.due)?.day ?? firstDay(month);
  return all.findLast((m) => m.some)?.day ?? lastDay(month);
}

// ─── the agenda ──────────────────────────────────────────────────────────────────────────────────

/** What a day left behind; a part that is off or has nothing is empty or null. */
export type DayRecord = {
  sessions: readonly CalendarSession[];
  protein: { grams: number; goal: number } | null;
  solves: readonly CalendarSolve[];
  habits: Amount | null;
};

export function dayRecord(data: CalendarData, day: DayKey): DayRecord {
  const { modules } = data;
  const grams = modules.protein ? wholeGrams(data.protein.get(day) ?? 0) : 0;
  const habits = modules.habits ? habitsAmount(data.habits, day, data.today) : null;
  return {
    sessions: (modules.gym && data.sessions.get(day)) || [],
    protein: grams ? { grams, goal: Math.round(data.goalsOn(day).proteinGoalG) } : null,
    solves: (modules.dsa && data.solves.get(day)) || [],
    habits: habits?.done ? habits : null,
  };
}

/** Rows a day lists before the rest is left to All tasks, and how many come next on an empty today. */
const MAX_ROWS = 8;
const NEXT_ROWS = 3;

/**
 * A day's tasks. Today also carries what is late, and keeps what was ticked today, so a slip is
 * undone where it happened. `next`: with nothing left today, the first few still to come.
 */
export function dayTasks<T extends TaskLite>(
  tasks: readonly T[],
  day: DayKey,
  today: DayKey,
  now: number,
): { list: T[]; next: T[] } {
  const done = tasks
    .filter(
      (t) => t.completedAt !== null && (day === today ? dayKey(t.completedAt) : t.dueDay) === day,
    )
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    // capped apart from the open ones: a mis-tapped task must stay in sight
    .slice(0, MAX_ROWS);
  const open = tasks.filter((t) => t.completedAt === null);
  if (day !== today) {
    const due = open.filter((t) => t.dueDay === day).sort(compareTasks);
    return { list: [...due.slice(0, MAX_ROWS), ...done], next: [] };
  }
  const v = todayView([...tasks], now);
  const due = [...v.overdue, ...v.today];
  const next = due.length
    ? []
    : open
        .filter((t) => t.dueDay !== null && t.dueDay > today)
        .sort(compareTasks)
        .slice(0, NEXT_ROWS);
  return { list: [...due.slice(0, MAX_ROWS), ...done], next };
}

// ─── turning pages ───────────────────────────────────────────────────────────────────────────────

/**
 * The sheets on the ring, each at its own place: the one at 3 lies on top of the one at 4. The
 * calendar's position runs from place to place; between two of them the upper sheet is rolling up.
 * Places never start over, so nothing jumps when a turn ends or a new one begins half-way.
 */
export type Sheets = {
  /** where the shown month is (or is being turned to) */
  at: number;
  months: Readonly<Record<number, MonthKey>>;
};

export const sheetsOn = (month: MonthKey): Sheets => ({ at: 0, months: { 0: month } });
export const shownMonth = (s: Sheets): MonthKey => s.months[s.at];

/** A far month is put right behind (or before) the shown one: any distance is one turn. */
export function turnTo(s: Sheets, month: MonthKey): Sheets {
  const by = monthsBetween(shownMonth(s), month);
  if (!by) return s;
  const at = s.at + Math.sign(by);
  // turning on from a turn that isn't over: its sheets stay until they are out of sight
  const kept = Math.abs(by) === 1 ? s.months : { [s.at]: shownMonth(s) };
  return { at, months: { ...kept, [at]: month } };
}

/** Everything but the shown sheet has left. */
export const settle = (s: Sheets): Sheets => ({ at: s.at, months: { [s.at]: shownMonth(s) } });

/**
 * The sheets to draw, lowest first. At rest both neighbours are there, ready to be turned to; during
 * a turn no new one joins, so building it can't make the turn stutter.
 */
export function mountedSheets(s: Sheets): { at: number; month: MonthKey }[] {
  const atRest = Object.keys(s.months).length === 1;
  const months = atRest
    ? {
        ...s.months,
        [s.at - 1]: addMonths(shownMonth(s), -1),
        [s.at + 1]: addMonths(shownMonth(s), 1),
      }
    : s.months;
  return Object.entries(months)
    .map(([at, month]) => ({ at: Number(at), month }))
    .sort((a, b) => b.at - a.at);
}

/** The share of a turn at which the page has come off the ring; the rest is its way out. */
export const LET_GO = 0.8;

/** Where a page `height` tall folds, from its top: past the ring it goes on up, `lift` px in all. */
export function foldAt(progress: number, height: number, lift: number): number {
  'worklet';
  return progress < LET_GO
    ? height * (1 - progress / LET_GO)
    : (-lift * (progress - LET_GO)) / (1 - LET_GO);
}
