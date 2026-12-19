/** The exercise library's vocabulary and search (spec §7.2). Pure: no React, no DB. */

export const MUSCLES = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
  'cardio',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'band',
  'kettlebell',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EXERCISE_TYPES = [
  'weight_reps',
  'bodyweight_reps',
  'duration',
  'distance_duration',
] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

/** Lower-body lifts get the bigger overload step (+5 kg instead of +2.5 kg). */
const LOWER: ReadonlySet<string> = new Set<Muscle>(['quads', 'hamstrings', 'glutes', 'calves']);
export const isLowerBody = (primaryMuscle: string) => LOWER.has(primaryMuscle);

export const isMuscle = (m: string): m is Muscle => (MUSCLES as readonly string[]).includes(m);
export const isEquipment = (e: string): e is Equipment =>
  (EQUIPMENT as readonly string[]).includes(e);
export const isExerciseType = (t: string): t is ExerciseType =>
  (EXERCISE_TYPES as readonly string[]).includes(t);

/** kg per stepper tap: the exercise's own step, else 2 kg for dumbbells/kettlebells, else 2.5 kg. */
export function weightStep(e: { weightStep?: number | null; equipment?: string | null }): number {
  if (e.weightStep && e.weightStep > 0) return e.weightStep;
  return e.equipment === 'dumbbell' || e.equipment === 'kettlebell' ? 2 : 2.5;
}

/** Steps the user can pick per exercise (spec: "dumbbells 1 kg / 2 kg — configurable"). */
export const WEIGHT_STEPS = [1, 1.25, 2, 2.5, 5] as const;

/** Dumbbells are logged per hand by default; volume counts both. */
export const defaultPerSide = (equipment?: string | null) => equipment === 'dumbbell';

export type LibraryExercise = {
  id: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string | null;
  type: string;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Library search: every word of the query must start a word of the name ("db row" does not match,
 * "row" matches "Barbell row"). Muscle matches primary or secondary; names starting with the query first.
 */
export function filterExercises<T extends LibraryExercise>(
  list: readonly T[],
  query: string,
  muscle: Muscle | null,
  equipment: Equipment | null,
): T[] {
  const words = norm(query).split(' ').filter(Boolean);
  const q = words.join(' ');
  const hits = list.filter((e) => {
    if (muscle && e.primaryMuscle !== muscle && !e.secondaryMuscles.includes(muscle)) return false;
    if (equipment && e.equipment !== equipment) return false;
    if (!words.length) return true;
    const nameWords = norm(e.name).split(' ');
    return words.every((w) => nameWords.some((n) => n.startsWith(w)));
  });
  if (!q) return hits;
  const starts = (e: T) => (norm(e.name).startsWith(q) ? 0 : 1);
  return [...hits].sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name));
}

export const MAX_EXERCISE_NAME = 50;

export type ExerciseInput = {
  name: string;
  primaryMuscle: Muscle;
  secondaryMuscles: Muscle[];
  equipment: Equipment;
  type: ExerciseType;
  weightStep: number | null;
  notes: string | null;
};

/** Why a custom exercise can't be saved, or null. Names are unique, case-insensitively. */
export function exerciseProblem(
  input: ExerciseInput,
  otherNames: readonly string[],
): 'name' | 'duplicate' | null {
  const name = input.name.trim();
  if (!name || name.length > MAX_EXERCISE_NAME) return 'name';
  if (otherNames.some((n) => n.trim().toLowerCase() === name.toLowerCase())) return 'duplicate';
  return null;
}
