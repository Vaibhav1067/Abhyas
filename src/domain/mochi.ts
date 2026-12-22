/** Which pose Mochi strikes for the day so far. Never sad, never a telling-off (DESIGN.md). */
import { proteinMet } from './fuel';
import type { BriefInput, Streak } from './today';

export const MOCHI_POSES = [
  'crown',
  'sparkle',
  'flex',
  'bowl',
  'laptop',
  'chai',
  'blanket',
  'sleepy',
  'hello',
] as const;
export type MochiPose = (typeof MOCHI_POSES)[number];

/** Today so far. A module that is off is null. */
export type MochiFacts = {
  hour: number;
  /** the longest streak */
  streak: Streak | null;
  session: BriefInput['session'];
  protein: { grams: number; goalG: number; waterMl: number } | null;
  dsa: { solvedToday: number; left: number } | null;
  /** habits due today */
  habits: { done: number; total: number } | null;
};

const CROWN_DAYS = 30;
const LATE_HOUR = 21;

export function mochiPose(f: MochiFacts): MochiPose {
  const { session, protein, dsa, habits } = f;
  const active =
    session === 'running' ||
    session === 'done' ||
    !!protein?.grams ||
    !!protein?.waterMl ||
    !!dsa?.solvedToday ||
    !!habits?.done;
  // a streak stays at 30 through rest days and until today counts, so ask what happened today
  const grewToday =
    !!f.streak &&
    {
      gym: session === 'done',
      protein: !!protein && proteinMet(protein.grams, protein.goalG),
      dsa: !!dsa?.solvedToday,
      habits: !!habits?.done,
    }[f.streak.key];
  // the biggest thing earned today wins
  if (f.streak?.days === CROWN_DAYS && grewToday) return 'crown';
  if (habits && habits.total > 0 && habits.done >= habits.total) return 'sparkle';
  if (session === 'done') return 'flex';
  if (protein && proteinMet(protein.grams, protein.goalG)) return 'bowl';
  if (dsa && dsa.solvedToday > 0 && dsa.left <= 0) return 'laptop';
  if (!active && f.hour >= LATE_HOUR) return 'chai';
  if (session === 'rest') return 'blanket';
  if (!active && f.hour >= 4 && f.hour < 12) return 'sleepy';
  return 'hello';
}
