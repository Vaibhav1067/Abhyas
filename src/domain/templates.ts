/**
 * Split-day templates: the default exercises for a day's name, the weekly sets per muscle, and the
 * time estimate on the session tile. Pure; exercise references are seed slugs.
 */
import type { Muscle } from './exercises';

export type DefaultItem = {
  slug: string;
  sets: number;
  repMin: number | null;
  repMax: number | null;
  restSec: number;
};

const x = (slug: string, sets: number, reps: [number, number] | null, restSec: number) => ({
  slug,
  sets,
  repMin: reps ? reps[0] : null,
  repMax: reps ? reps[1] : null,
  restSec,
});

type Block =
  | 'push'
  | 'pull'
  | 'legs'
  | 'upper'
  | 'lower'
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'biceps'
  | 'triceps'
  | 'fullBody'
  | 'core';

/** Each block in priority order: compounds first, isolation last. */
const BLOCKS: Record<Block, DefaultItem[]> = {
  push: [
    x('barbell-bench-press', 4, [6, 10], 150),
    x('overhead-press', 3, [6, 10], 150),
    x('incline-dumbbell-press', 3, [8, 12], 120),
    x('lateral-raise', 3, [12, 15], 60),
    x('triceps-pushdown', 3, [10, 12], 60),
    x('overhead-triceps-extension', 3, [10, 12], 60),
  ],
  pull: [
    x('barbell-row', 4, [6, 10], 150),
    x('lat-pulldown', 3, [8, 12], 90),
    x('seated-cable-row', 3, [10, 12], 90),
    x('face-pull', 3, [12, 15], 60),
    x('barbell-curl', 3, [8, 12], 60),
    x('hammer-curl', 3, [10, 12], 60),
  ],
  legs: [
    x('back-squat', 4, [5, 8], 180),
    x('romanian-deadlift', 3, [8, 10], 150),
    x('leg-press', 3, [10, 12], 120),
    x('lying-leg-curl', 3, [10, 12], 90),
    x('leg-extension', 3, [12, 15], 60),
    x('standing-calf-raise', 4, [10, 15], 60),
  ],
  upper: [
    x('barbell-bench-press', 4, [6, 10], 150),
    x('barbell-row', 4, [6, 10], 150),
    x('overhead-press', 3, [8, 10], 120),
    x('lat-pulldown', 3, [8, 12], 90),
    x('barbell-curl', 2, [10, 12], 60),
    x('triceps-pushdown', 2, [10, 12], 60),
  ],
  lower: [
    x('back-squat', 4, [5, 8], 180),
    x('romanian-deadlift', 3, [8, 10], 150),
    x('bulgarian-split-squat', 3, [8, 12], 90),
    x('lying-leg-curl', 3, [10, 12], 90),
    x('standing-calf-raise', 3, [10, 15], 60),
    x('hanging-leg-raise', 3, [10, 15], 60),
  ],
  chest: [
    x('barbell-bench-press', 4, [6, 10], 150),
    x('incline-dumbbell-press', 3, [8, 12], 120),
    x('machine-chest-press', 3, [10, 12], 90),
    x('cable-crossover', 3, [12, 15], 60),
    x('chest-dip', 3, [8, 12], 90),
  ],
  back: [
    x('deadlift', 3, [5, 5], 180),
    x('pull-up', 3, [6, 10], 120),
    x('barbell-row', 4, [8, 10], 120),
    x('lat-pulldown', 3, [10, 12], 90),
    x('seated-cable-row', 3, [10, 12], 90),
    x('face-pull', 3, [12, 15], 60),
  ],
  shoulders: [
    x('overhead-press', 4, [6, 10], 150),
    x('seated-dumbbell-press', 3, [8, 12], 90),
    x('lateral-raise', 4, [12, 15], 60),
    x('rear-delt-fly', 3, [12, 15], 60),
    x('dumbbell-shrug', 3, [10, 12], 60),
  ],
  arms: [
    x('barbell-curl', 3, [8, 12], 60),
    x('skull-crusher', 3, [8, 12], 60),
    x('hammer-curl', 3, [10, 12], 60),
    x('rope-pushdown', 3, [10, 12], 60),
    x('incline-dumbbell-curl', 3, [10, 12], 60),
    x('overhead-triceps-extension', 3, [10, 12], 60),
  ],
  biceps: [
    x('barbell-curl', 3, [8, 12], 60),
    x('hammer-curl', 3, [10, 12], 60),
    x('preacher-curl', 3, [10, 12], 60),
  ],
  triceps: [
    x('close-grip-bench-press', 3, [6, 10], 120),
    x('rope-pushdown', 3, [10, 12], 60),
    x('overhead-triceps-extension', 3, [10, 12], 60),
  ],
  fullBody: [
    x('back-squat', 3, [5, 8], 150),
    x('barbell-bench-press', 3, [6, 10], 150),
    x('barbell-row', 3, [6, 10], 120),
    x('overhead-press', 2, [8, 10], 90),
    x('romanian-deadlift', 2, [8, 10], 120),
    x('plank', 3, null, 60),
  ],
  core: [
    x('hanging-leg-raise', 3, [10, 15], 60),
    x('cable-crunch', 3, [12, 15], 60),
    x('plank', 3, null, 60),
  ],
};

/** Word stems in a day name → blocks. Order matters: "full" before anything a full-body name contains. */
const KEYWORDS: [RegExp, Block][] = [
  [/\bfull\b/, 'fullBody'],
  [/\bpush/, 'push'],
  [/\bpull/, 'pull'],
  [/\bupper/, 'upper'],
  [/\blower/, 'lower'],
  [/\blegs?\b/, 'legs'],
  [/\bchest/, 'chest'],
  [/\bback\b/, 'back'],
  [/\bshoulders?\b/, 'shoulders'],
  [/\barms?\b/, 'arms'],
  [/\bbiceps?\b/, 'biceps'],
  [/\btriceps?\b/, 'triceps'],
  [/\b(core|abs)\b/, 'core'],
];

export const DEFAULT_EXERCISES_PER_DAY = 6;
/** Rest between sets when the template has none. */
export const DEFAULT_REST_SEC = 90;

/**
 * Default exercises for a split day named like "Back & Biceps": the blocks the name mentions share
 * six slots (any leftover goes to the first), duplicates dropped. An unknown name ("Day 4") gets none:
 * an empty day the user fills beats a guess.
 */
export function defaultTemplateFor(dayName: string): DefaultItem[] {
  const name = dayName.toLowerCase();
  const blocks = KEYWORDS.filter(([re]) => re.test(name)).map(([, b]) => b);
  if (blocks.includes('fullBody')) return BLOCKS.fullBody;
  if (!blocks.length) return [];
  const share = Math.max(1, Math.floor(DEFAULT_EXERCISES_PER_DAY / blocks.length));
  const out: DefaultItem[] = [];
  const seen = new Set<string>();
  const take = (b: Block, n: number) => {
    for (const item of BLOCKS[b]) {
      if (n <= 0) return;
      if (seen.has(item.slug)) continue;
      seen.add(item.slug);
      out.push(item);
      n--;
    }
  };
  blocks.forEach((b) => take(b, share));
  // fill to six from the first block if dedupe or rounding left room ("Chest & Triceps")
  take(blocks[0], DEFAULT_EXERCISES_PER_DAY - out.length);
  return out;
}

/** Minutes for a template: ~45 s per set, its rest, and 5 min to warm up; rounded to 5. */
export function estimateMinutes(items: readonly { sets: number; restSec: number | null }[]) {
  if (!items.length) return 0;
  const sec = items.reduce((t, i) => t + i.sets * (45 + (i.restSec ?? DEFAULT_REST_SEC)), 300);
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}

/** How muscles roll up into the weekly-overview groups. Cardio is not a group. */
export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
const GROUP_OF: Partial<Record<Muscle, MuscleGroup>> = {
  chest: 'chest',
  back: 'back',
  shoulders: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  calves: 'legs',
  core: 'core',
};
export const groupOf = (m: string): MuscleGroup | undefined => GROUP_OF[m as Muscle];

/** Weekly working sets below this, for a group the split trains at all, earn the "is low" hint. */
export const LOW_WEEKLY_SETS = 10;

/**
 * Target sets per muscle group in a week, from each training day's template (primary muscle only).
 * A rotation is scaled to 7 days: a 4-day cycle repeats 1.75 times a week.
 */
export function weeklySets(
  days: readonly { items: readonly { sets: number; primaryMuscle: string }[] }[],
  cycleLength: number | null,
): Record<MuscleGroup, number> {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
  for (const d of days)
    for (const i of d.items) {
      const g = groupOf(i.primaryMuscle);
      if (g) out[g] += i.sets;
    }
  if (cycleLength && cycleLength > 0 && cycleLength !== 7) {
    for (const g of MUSCLE_GROUPS) out[g] = Math.round((out[g] * 7) / cycleLength);
  }
  return out;
}

/** The weakest big group (core excluded), if it falls under LOW_WEEKLY_SETS while others train more. */
export function lowGroup(sets: Record<MuscleGroup, number>): MuscleGroup | null {
  const big = MUSCLE_GROUPS.filter((g) => g !== 'core');
  if (!big.some((g) => sets[g] >= LOW_WEEKLY_SETS)) return null;
  const lowest = [...big].sort((a, b) => sets[a] - sets[b])[0];
  return sets[lowest] < LOW_WEEKLY_SETS ? lowest : null;
}
