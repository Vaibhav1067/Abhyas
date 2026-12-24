/** How hard to take today's session, picked on the preview before a workout starts. Pure. */
export const EFFORTS = ['light', 'normal', 'hard'] as const;
export type Effort = (typeof EFFORTS)[number];

/**
 * Sets for an exercise at this effort: light drops a third (at least 1 stays), hard adds one.
 * Weights are left alone on purpose: the next session copies this one, so a lighter weight today
 * would quietly become the new normal.
 */
export function effortSets(sets: number, effort: Effort): number {
  if (effort === 'light') return Math.max(1, Math.round((sets * 2) / 3));
  return effort === 'hard' ? sets + 1 : sets;
}
