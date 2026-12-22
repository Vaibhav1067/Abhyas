import type { Metric, MetricChange, Range } from '@/domain/insights';
import { strings } from '@/strings';
import { type DayKey, parseDay } from '@/utils/dates';

const s = strings.insights;

/** "112 g", "12,400 kg", "3 h 20 min", "83%"; a dash when there is nothing to show. */
export function metricText(key: Metric, n: number | null): string {
  if (n === null) return '–';
  const whole = Math.round(n);
  if (key !== 'focus') return s.values[key](whole.toLocaleString());
  return whole < 60 ? s.minutes(whole) : s.hours(Math.floor(whole / 60), whole % 60);
}

/** The difference between the two numbers as shown (rounded), so it always adds up:
 * "+8 g", "−2", "Same" (or "up 8 g" for a screen reader); null when there is nothing to compare. */
export function changeText({ key, now, before }: MetricChange, spoken = false): string | null {
  if (now === null || before === null) return null;
  const change = Math.round(now) - Math.round(before);
  const size = Math.abs(change);
  if (size === 0) return s.same;
  const value = key === 'habits' ? s.points(size) : metricText(key, size);
  if (change > 0) return spoken ? s.upLabel(value) : s.up(value);
  return spoken ? s.downLabel(value) : s.down(value);
}

/** "23 Dec", "21 – 27 Dec", "28 Dec – 3 Jan"; with the year when it isn't this one. */
export function rangeText({ from, to }: Range, today: DayKey): string {
  const [a, b] = [parseDay(from), parseDay(to)];
  const month = (d: Date) => strings.fuel.months[d.getMonth()];
  const year = to.slice(0, 4) === today.slice(0, 4) ? '' : ` ${b.getFullYear()}`;
  const end = `${b.getDate()} ${month(b)}${year}`;
  if (from === to) return end;
  const start = a.getMonth() === b.getMonth() ? a.getDate() : `${a.getDate()} ${month(a)}`;
  return `${start} – ${end}`;
}
