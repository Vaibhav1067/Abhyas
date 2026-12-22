/**
 * Day keys are local `YYYY-MM-DD` strings in device time (the user lives in Asia/Kolkata).
 * Anything that happens at an instant (a workout start, a food entry) belongs to the day of that instant,
 * so a workout started at 23:50 stays on its start day even if it ends after midnight.
 */
export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local day key for an instant (default: now). */
export function dayKey(at: Date | number = Date.now()): DayKey {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of a day key. */
export function parseDay(day: DayKey): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Calendar arithmetic (Date normalises month/year overflow, including leap days). */
export function addDays(day: DayKey, n: number): DayKey {
  const d = parseDay(day);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** ISO weekday, 1 = Monday … 7 = Sunday (matches `program_days.weekday`). */
export function isoWeekday(day: DayKey): number {
  return parseDay(day).getDay() || 7;
}

/** Monday of the week containing `day` (weeks start on Monday). */
export function weekStart(day: DayKey): DayKey {
  return addDays(day, 1 - isoWeekday(day));
}

/** Whole calendar days from `a` to `b` (negative if `b` is earlier); DST-safe via rounding. */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}
