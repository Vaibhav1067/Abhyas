import {
  CATEGORY_TONES,
  type CategoryTone,
  type Countdown,
  countdown,
  type TaskLite,
} from '@/domain/tasks';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { strings } from '@/strings';
import { addDays, dayKey, type DayKey } from '@/utils/dates';

const t = strings.tasks;

/** The number a countdown shows in Doto, and the words beside it. Under 24 h it counts hours. */
export function countdownParts(c: Countdown): { value: number; unit: string } {
  const words = c.state === 'overdue' ? t.late : t.left;
  if (c.minutes !== null && c.minutes < 24 * 60) {
    return c.minutes < 60
      ? { value: c.minutes, unit: words.min }
      : { value: Math.floor(c.minutes / 60), unit: words.h };
  }
  return c.days === 0
    ? { value: 0, unit: t.dueToday }
    : { value: c.days, unit: words.days(c.days) };
}

/** "3 days left", "2 h late", "due today". */
export function countdownText(c: Countdown): string {
  const { value, unit } = countdownParts(c);
  return c.minutes === null && c.days === 0 ? unit : `${value} ${unit}`;
}

/** "Today", "Tomorrow", "Yesterday", else "Wed 16 Dec". */
export const taskDayLabel = (day: DayKey, today: DayKey) =>
  day === addDays(today, 1) ? t.tomorrow : dayLabel(day, today);

type Described = TaskLite & {
  category: { name: string } | null;
  subtasks: { done: boolean }[];
};

/**
 * The line under a task: countdown (deadlines and late tasks), day, time, category, priority when
 * it isn't the default, checklist progress. `day: false` when a heading already says the day;
 * `countdown` shows or hides the time left whatever kind of task it is (a late one always says so).
 */
export function taskSubtitle(
  task: Described,
  now: number,
  { day = true, countdown: counts = task.isDeadline }: { day?: boolean; countdown?: boolean } = {},
): string {
  const today = dayKey(now);
  const steps = task.subtasks.length
    ? t.steps(task.subtasks.filter((s) => s.done).length, task.subtasks.length)
    : null;
  if (task.completedAt !== null) {
    const on = t.doneOn(taskDayLabel(dayKey(task.completedAt), today));
    return [on, task.category?.name, steps].filter(Boolean).join(' · ');
  }
  const c = countdown(task, now);
  return [
    c && (counts || c.state === 'overdue') ? countdownText(c) : null,
    day && task.dueDay ? taskDayLabel(task.dueDay, today) : null,
    task.dueTime,
    task.category?.name,
    task.priority === 'med' ? null : t.priorityNote[task.priority],
    steps,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The stored tone if it is one we know (a backup could hold anything). */
export const toneOf = (category: { tone: string | null } | null): CategoryTone | undefined =>
  CATEGORY_TONES.find((tone) => tone === category?.tone);
