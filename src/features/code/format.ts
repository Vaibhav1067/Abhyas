import { dayLabel } from '@/features/fuel/components/DayHeader';
import { strings } from '@/strings';
import type { DayKey } from '@/utils/dates';

/** "206. Reverse Linked List", or just the title for a problem without a number. */
export const logTitle = (p: { lcNumber: number | null; title: string }) =>
  strings.codeLog.picked(p.lcNumber, p.title);

/** "Today · With a hint · Medium · 25 min" */
export function logSubtitle(
  l: {
    day: DayKey;
    status: keyof typeof strings.code.statuses;
    difficulty: keyof typeof strings.code.difficulties;
    timeMin: number | null;
  },
  today: DayKey,
): string {
  return [
    dayLabel(l.day, today),
    strings.code.statuses[l.status],
    strings.code.difficulties[l.difficulty],
    l.timeMin != null ? strings.code.minutes(l.timeMin) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
