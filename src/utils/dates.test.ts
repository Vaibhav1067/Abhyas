import { addDays, dayKey, daysBetween, isoWeekday, parseDay, weekStart } from './dates';

describe('dayKey (Asia/Kolkata, UTC+5:30)', () => {
  it('runs in the user zone (jest.setup.js pins TZ)', () => {
    expect(new Date(0).getTimezoneOffset()).toBe(-330);
  });

  it('uses local time, not UTC', () => {
    // 2024-03-10 19:00 UTC = 2024-03-11 00:30 IST
    expect(dayKey(Date.UTC(2024, 2, 10, 19, 0))).toBe('2024-03-11');
    // 18:29 UTC = 23:59 IST, still the same local day
    expect(dayKey(Date.UTC(2024, 2, 10, 18, 29))).toBe('2024-03-10');
  });

  it('flips exactly at local midnight', () => {
    expect(dayKey(new Date(2024, 2, 10, 23, 59, 59, 999))).toBe('2024-03-10');
    expect(dayKey(new Date(2024, 2, 11, 0, 0, 0, 0))).toBe('2024-03-11');
  });

  it('a workout started at 23:50 belongs to its start day', () => {
    const startedAt = new Date(2024, 11, 31, 23, 50).getTime();
    const endedAt = startedAt + 75 * 60_000; // ends 01:05 next year
    expect(dayKey(startedAt)).toBe('2024-12-31');
    expect(dayKey(endedAt)).toBe('2025-01-01');
  });

  it('handles the leap day', () => {
    expect(dayKey(new Date(2024, 1, 29, 12))).toBe('2024-02-29');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-02-29', 1)).toBe('2024-03-01');
    expect(addDays('2023-02-28', 1)).toBe('2023-03-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2024-02-29', 365)).toBe('2025-02-28');
  });
});

describe('weeks start on Monday', () => {
  it('isoWeekday', () => {
    expect(isoWeekday('2024-03-11')).toBe(1); // Monday
    expect(isoWeekday('2024-03-17')).toBe(7); // Sunday
  });

  it('weekStart', () => {
    expect(weekStart('2024-03-11')).toBe('2024-03-11');
    expect(weekStart('2024-03-17')).toBe('2024-03-11');
    expect(weekStart('2024-03-03')).toBe('2024-02-26'); // crosses into a leap February
    expect(weekStart('2025-01-01')).toBe('2024-12-30'); // crosses a year
  });

  it('parseDay round-trips', () => {
    expect(dayKey(parseDay('2024-02-29'))).toBe('2024-02-29');
  });
});

describe('daysBetween', () => {
  it('counts calendar days across months, years and the leap day', () => {
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-05-01', '2026-12-19')).toBe(-133);
    expect(daysBetween('2026-12-19', '2026-12-19')).toBe(0);
  });
});
