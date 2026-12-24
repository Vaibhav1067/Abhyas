import { DAY_PARTS, type DayMark, type MonthKey, monthsBetween } from '@/domain/calendar';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { strings } from '@/strings';
import { type DayKey, daysBetween } from '@/utils/dates';

const s = strings.plan;

/** "December", or "Dec 2025" once the name alone could mean another year's. */
export function monthName(month: MonthKey, thisMonth: MonthKey): string {
  const [year, m] = month.split('-').map(Number);
  return Math.abs(monthsBetween(thisMonth, month)) < 11
    ? s.months[m - 1]
    : `${strings.fuel.months[m - 1]} ${year}`;
}

/** A day as read out: its date, then what the page shows for it. */
export function dayText(day: DayKey, mark: DayMark | undefined, today: DayKey): string {
  const done = mark ? DAY_PARTS.filter((p) => mark.parts[p]).map((p) => s.parts[p]) : [];
  return [
    dayLabel(day, today),
    ...(mark?.full ? [s.fullDay] : done),
    mark?.due ? s.dueCount(mark.due) : null,
    mark?.planned ? s.plannedNamed(mark.planned.name) : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** "in 7 days"; nothing for today and tomorrow, whose names say it, and for days gone by. */
export function awayText(day: DayKey, today: DayKey): string | null {
  const days = daysBetween(today, day);
  return days > 1 ? s.inDays(days) : null;
}
