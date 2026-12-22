import { habitTarget, type HabitLite, isDone, weekOf } from '@/domain/habits';
import { strings } from '@/strings';
import type { DayKey } from '@/utils/dates';

const s = strings.habits;

/** "Every day", "Mon · Wed", "3 times a week". */
export function scheduleText({ schedule }: Pick<HabitLite, 'schedule'>): string {
  if (schedule.kind === 'daily') return s.everyDay;
  if (schedule.kind === 'times_per_week') return s.timesAWeek(schedule.times);
  return [...schedule.days]
    .sort((a, b) => a - b)
    .map((d) => strings.split.weekdays[d - 1])
    .join(' · ');
}

/** "12 days", or weeks for an X-times-a-week habit. */
export const streakText = (h: Pick<HabitLite, 'schedule'>, n: number) =>
  h.schedule.kind === 'times_per_week' ? s.streakWeeks(n) : s.streakDays(n);

export const unitOf = (h: Pick<HabitLite, 'type'>) =>
  h.type === 'duration' ? strings.units.min : '';

/** "5 min" or "1": what one tap adds. */
export const amountText = (h: Pick<HabitLite, 'type'>, n: number) => `${n} ${unitOf(h)}`.trim();

/** What is left to say about today: "10 of 20 min", "1 of 3 this week"; '' for a plain daily tick. */
export function progressText(h: HabitLite, today: DayKey): string {
  const parts: string[] = [];
  if (h.type !== 'yes_no')
    parts.push(s.progress(h.values.get(today) ?? 0, habitTarget(h), unitOf(h)));
  if (h.schedule.kind === 'times_per_week')
    parts.push(
      s.thisWeek(weekOf(today).filter((d) => d <= today && isDone(h, d)).length, h.schedule.times),
    );
  return parts.join(' · ');
}
