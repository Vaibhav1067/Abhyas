/**
 * Tasks and deadlines (spec §7.6): the four views, countdowns, exam mode, reminder instants and
 * form checks. Pure: no React, no DB. `now` is always an epoch-ms instant, read in device time.
 */
import { addDays, dayKey, type DayKey, daysBetween, parseDay } from '@/utils/dates';

export const PRIORITIES = ['low', 'med', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** The bundled Exam category; its fixed id survives a rename. */
export const EXAM_CATEGORY_ID = 'seed-category-exam';
export const EXAM_WINDOW_DAYS = 14;

/** Theme colour tokens a category can wear. */
export const CATEGORY_TONES = [
  'dsa',
  'session',
  'accent',
  'sticker',
  'habit',
  'alert',
  'water',
] as const;
export type CategoryTone = (typeof CATEGORY_TONES)[number];

export type TaskLite = {
  categoryId: string | null;
  dueDay: DayKey | null;
  /** local `HH:mm` */
  dueTime: string | null;
  priority: Priority;
  isDeadline: boolean;
  completedAt: number | null;
  createdAt: number;
};

type Due = Pick<TaskLite, 'dueDay' | 'dueTime'>;

const isOpen = (t: Pick<TaskLite, 'completedAt'>) => t.completedAt === null;

/** Local instant `minutes` after midnight of `day` (wall-clock, so DST-safe). */
function instant(day: DayKey, minutes: number): number {
  const d = parseDay(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes).getTime();
}

/** `HH:mm` → minutes after midnight. */
export function minuteOfDay(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

// ─── countdown ───────────────────────────────────────────────────────────────────────────────────

export type Countdown = {
  state: 'overdue' | 'today' | 'upcoming';
  /** calendar days left, or late when overdue (0 = its time passed earlier today) */
  days: number;
  /** minutes left, or late when overdue; null without a due time */
  minutes: number | null;
};

/** Without a due time a task is due all day, so it is overdue only from the next day. */
export function countdown({ dueDay, dueTime }: Due, now: number): Countdown | null {
  if (!dueDay) return null;
  const diff = daysBetween(dayKey(now), dueDay);
  const left = dueTime ? instant(dueDay, minuteOfDay(dueTime)) - now : null;
  const overdue = left === null ? diff < 0 : left < 0;
  return {
    state: overdue ? 'overdue' : diff === 0 ? 'today' : 'upcoming',
    days: Math.abs(diff),
    // whole minutes: "1 min left" until the instant itself, "1 min late" only after a full one
    minutes: left === null ? null : overdue ? Math.floor(-left / 60_000) : Math.ceil(left / 60_000),
  };
}

// ─── views ───────────────────────────────────────────────────────────────────────────────────────

const RANK: Record<Priority, number> = { high: 0, med: 1, low: 2 };
const LAST = '~'; // sorts after any day or time

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Due day, then time, then priority, then oldest first. No day or no time goes last. */
export function compareTasks(a: TaskLite, b: TaskLite): number {
  return (
    cmp(a.dueDay ?? LAST, b.dueDay ?? LAST) ||
    cmp(a.dueTime ?? LAST, b.dueTime ?? LAST) ||
    RANK[a.priority] - RANK[b.priority] ||
    a.createdAt - b.createdAt
  );
}

const openSorted = <T extends TaskLite>(tasks: T[]) => tasks.filter(isOpen).sort(compareTasks);

/** Open tasks due today, and the ones already late (including a time that passed today). */
export function todayView<T extends TaskLite>(
  tasks: T[],
  now: number,
): { overdue: T[]; today: T[] } {
  const out: { overdue: T[]; today: T[] } = { overdue: [], today: [] };
  for (const t of openSorted(tasks)) {
    const state = countdown(t, now)?.state;
    if (state === 'overdue' || state === 'today') out[state].push(t);
  }
  return out;
}

/** Open tasks after today, grouped by day. Tasks without a date come last, as `day: null`. */
export function upcomingView<T extends TaskLite>(
  tasks: T[],
  now: number,
): { day: DayKey | null; tasks: T[] }[] {
  const today = dayKey(now);
  const out: { day: DayKey | null; tasks: T[] }[] = [];
  for (const t of openSorted(tasks)) {
    if (t.dueDay && t.dueDay <= today) continue;
    const group = out[out.length - 1];
    if (group && group.day === t.dueDay) group.tasks.push(t);
    else out.push({ day: t.dueDay, tasks: [t] });
  }
  return out;
}

/**
 * Open tasks per category, in the order `categories` is given; empty ones are left out. Pass the
 * archived categories too, so their open tasks keep a heading. No category comes last, as null.
 */
export function categoryView<T extends TaskLite, C extends { id: string }>(
  tasks: T[],
  categories: C[],
): { category: C | null; tasks: T[] }[] {
  const byId = new Map<string | null, T[]>([
    ...categories.map((c): [string, T[]] => [c.id, []]),
    [null, []],
  ]);
  for (const t of openSorted(tasks)) (byId.get(t.categoryId) ?? byId.get(null))?.push(t);
  return [...categories, null]
    .map((category) => ({ category, tasks: byId.get(category?.id ?? null) ?? [] }))
    .filter((g) => g.tasks.length > 0);
}

/** Finished tasks, latest first. */
export const doneView = <T extends TaskLite>(tasks: T[]): T[] =>
  tasks.filter((t) => !isOpen(t)).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

/** Exam mode: the next open task in the Exam category due within 14 days and not yet past. */
export function nextExam<T extends TaskLite>(tasks: T[], now: number): T | undefined {
  return openSorted(tasks).find((t) => {
    if (t.categoryId !== EXAM_CATEGORY_ID) return false;
    const c = countdown(t, now);
    return c !== null && c.state !== 'overdue' && c.days <= EXAM_WINDOW_DAYS;
  });
}

// ─── reminders ───────────────────────────────────────────────────────────────────────────────────

export type DeadlineReminder = { daysBefore: 3 | 1 | 0; at: number };

/**
 * When an open deadline should remind: 3 days before, 1 day before and the morning of, each at
 * `morningMinute` (minutes after midnight). Skips instants already past, and a "morning of" that
 * would come at or after the due time. Quiet hours are the scheduler's job.
 */
export function deadlineReminders(
  t: Due & Pick<TaskLite, 'isDeadline' | 'completedAt'>,
  now: number,
  morningMinute: number,
): DeadlineReminder[] {
  const { dueDay, dueTime } = t;
  if (!t.isDeadline || !isOpen(t) || !dueDay) return [];
  const due = dueTime ? instant(dueDay, minuteOfDay(dueTime)) : Infinity;
  return ([3, 1, 0] as const)
    .map((daysBefore) => ({ daysBefore, at: instant(addDays(dueDay, -daysBefore), morningMinute) }))
    .filter(({ at }) => at > now && at < due);
}

// ─── forms ───────────────────────────────────────────────────────────────────────────────────────

export const MAX_TASK_TITLE = 120;
export const MAX_CATEGORY_NAME = 30;
const MAX_LINK = 2048;

export type SubtaskInput = {
  /** kept across edits; missing = new */
  id?: string;
  title: string;
  done: boolean;
};

export type TaskInput = {
  title: string;
  notes: string;
  categoryId: string | null;
  dueDay: DayKey | null;
  dueTime: string | null;
  priority: Priority;
  isDeadline: boolean;
  link: string;
  /** in display order; blank ones are dropped on save */
  subtasks: SubtaskInput[];
};

export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(parseDay(s)) === s;

/**
 * Safe to hand to Linking.openURL: http(s) only (no `javascript:`, `intent:`, `file:`), and no
 * `user@host` that disguises the real site. A regex because React Native's URL doesn't validate.
 */
export const isSafeLink = (s: string) =>
  s.length <= MAX_LINK && /^https?:\/\/[^\s/?#@\\]+([/?#][^\s\\]*)?$/i.test(s);

/** Trims a typed link and gives a bare domain ("leetcode.com/x") its `https://`. */
export function normalizeLink(s: string): string {
  const link = s.trim();
  return /^[a-z\d-]+(\.[a-z\d-]+)+(:\d+)?([/?#]|$)/i.test(link) ? `https://${link}` : link;
}

export type TaskProblem = 'title' | 'day' | 'time' | 'deadline' | 'link' | 'subtask';

/** What stops a task from saving, or null. `deadline` = flagged as one but without a due day. */
export function taskProblem(v: TaskInput): TaskProblem | null {
  const title = v.title.trim();
  if (!title || title.length > MAX_TASK_TITLE) return 'title';
  if (v.dueDay !== null && !isDay(v.dueDay)) return 'day';
  if (v.dueTime !== null && !(v.dueDay && isTime(v.dueTime))) return 'time';
  if (v.isDeadline && !v.dueDay) return 'deadline';
  const link = normalizeLink(v.link);
  if (link && !isSafeLink(link)) return 'link';
  if (v.subtasks.some((s) => s.title.trim().length > MAX_TASK_TITLE)) return 'subtask';
  return null;
}

export type CategoryInput = { name: string; tone: CategoryTone };
export type CategoryProblem = 'name' | 'duplicate';

/** What stops a category from saving, or null. `others` = the other active categories. */
export function categoryProblem(
  v: CategoryInput,
  others: { name: string }[],
): CategoryProblem | null {
  const name = v.name.trim();
  if (!name || name.length > MAX_CATEGORY_NAME) return 'name';
  const taken = others.some((c) => c.name.toLowerCase() === name.toLowerCase());
  return taken ? 'duplicate' : null;
}
