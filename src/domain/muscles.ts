import { type Muscle, MUSCLES } from './exercises';
import type { SetType } from './lifting';
import { groupOf, MUSCLE_GROUPS, type MuscleGroup } from './templates';

/** What glows on the figure: every muscle but the heart. */
export const BODY_MUSCLES: readonly Muscle[] = MUSCLES.filter((m) => m !== 'cardio');

const HOUR = 3_600_000;
/** hours until a muscle is cool again */
const COOLS = 84;
/** so many working sets just done make it white-hot */
const FULL = 8;
/** a set counts this much for a muscle that only helped */
const HELPED = 0.4;
/** cooler than this is rested */
const RESTED = 0.2;

export type WorkedSet = {
  day: string;
  startedAt: number;
  setType: SetType;
  primaryMuscle: string;
  /** muscles that helped */
  helpers: readonly string[];
};

const working = (s: WorkedSet) => s.setType !== 'warmup';

/** How warm each of BODY_MUSCLES still is from the last days' working sets, 0–1. */
export const muscleHeat = (sets: readonly WorkedSet[], now: number): number[] =>
  BODY_MUSCLES.map((m) => {
    const load = sets.filter(working).reduce((sum, s) => {
      const part = s.primaryMuscle === m ? 1 : s.helpers.includes(m) ? HELPED : 0;
      return sum + part * Math.max(0, 1 - Math.max(0, now - s.startedAt) / (COOLS * HOUR));
    }, 0);
    return Math.min(1, load / FULL);
  });

/** The groups with nothing warm left in them, and the others. */
export function restedGroups(heat: readonly number[]): Record<'rested' | 'warm', MuscleGroup[]> {
  const isWarm = (g: MuscleGroup) =>
    BODY_MUSCLES.some((m, i) => groupOf(m) === g && heat[i] >= RESTED);
  return {
    rested: MUSCLE_GROUPS.filter((g) => !isWarm(g)),
    warm: MUSCLE_GROUPS.filter(isWarm),
  };
}

/** Working sets for a muscle since `from`: its own, those it helped in, and the last day of either. */
export function workOf(sets: readonly WorkedSet[], muscle: Muscle, from: string) {
  const recent = sets.filter((s) => working(s) && s.day >= from);
  const own = recent.filter((s) => s.primaryMuscle === muscle);
  const helped = recent.filter((s) => s.primaryMuscle !== muscle && s.helpers.includes(muscle));
  const days = (own.length ? own : helped).map((s) => s.day).sort();
  return { own: own.length, helped: helped.length, last: days.at(-1) ?? null };
}
