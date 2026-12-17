import { z } from 'zod';

import type { DayKey } from '@/utils/dates';

/** Goal defaults (spec §6) used by onboarding, Skip and the daily snapshot. */
export const goalDefaults = {
  proteinGoalG: 120,
  waterGoalMl: 3000,
  dsaTarget: 200,
  dsaTargetDate: '2027-05-01',
  dsaLanguage: 'Java',
} as const;

export const LIMITS = {
  bodyWeightKg: [30, 250],
  proteinGoalG: [20, 400],
  waterGoalMl: [500, 8000],
  dsaTarget: [1, 3000],
  dsaSolvedBefore: [0, 5000],
} as const satisfies Record<string, readonly [number, number]>;

/**
 * 1.6 g/kg: where gains in lean mass level off in Morton et al. (2018, Br J Sports Med,
 * a meta-analysis of 49 trials); 2.2 g/kg is that study's upper bound.
 */
export const PROTEIN_FACTOR = { min: 1.2, max: 2.2, step: 0.1, default: 1.6 } as const;

export const DSA_LANGUAGES = ['Java', 'C++', 'Python', 'JavaScript'] as const;

/** Suggested daily protein in whole grams, or null without a usable body weight. */
export function suggestProteinGoal(bodyWeightKg: number | null | undefined, factor: number) {
  if (!bodyWeightKg || bodyWeightKg <= 0 || !Number.isFinite(bodyWeightKg)) return null;
  return Math.round(bodyWeightKg * factor);
}

/** A real calendar day as `YYYY-MM-DD` (rejects 2027-02-30). */
export function isDayKey(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Text inputs hold strings (so "70." survives typing); the schema turns them into numbers. */
const num = ([min, max]: readonly [number, number], int = true) =>
  z
    .string()
    .trim()
    .min(1)
    .transform(Number)
    .pipe(int ? z.number().int().min(min).max(max) : z.number().min(min).max(max));

/** Profile + goals as edited in onboarding and Settings → Goals. */
export const goalsFormSchema = z.object({
  name: z.string().trim().max(40),
  bodyWeightKg: z.union([z.literal(''), num(LIMITS.bodyWeightKg, false)]),
  proteinFactor: z.number().min(PROTEIN_FACTOR.min).max(PROTEIN_FACTOR.max),
  proteinGoalG: num(LIMITS.proteinGoalG),
  waterGoalMl: num(LIMITS.waterGoalMl),
  dsaTarget: num(LIMITS.dsaTarget),
  dsaTargetDate: z.string().trim().refine(isDayKey),
  dsaLanguage: z.string().trim().min(1).max(20),
  dsaSolvedBefore: num(LIMITS.dsaSolvedBefore),
});
export type GoalsFormInput = z.input<typeof goalsFormSchema>;
export type GoalsForm = z.output<typeof goalsFormSchema>;

/** Form fields by the module that shows them; `profile` is always shown. */
export const GOAL_FIELDS = {
  profile: ['name'],
  protein: ['bodyWeightKg', 'proteinFactor', 'proteinGoalG', 'waterGoalMl'],
  dsa: ['dsaTarget', 'dsaTargetDate', 'dsaLanguage', 'dsaSolvedBefore'],
} as const satisfies Record<string, readonly (keyof GoalsFormInput)[]>;

/**
 * Parses the form field by field: an invalid field takes its value from `fallback` instead of
 * failing the whole form. For Skip, and for fields of hidden modules the user can't see or fix.
 */
export function goalsFormLenient(values: GoalsFormInput, fallback: GoalsFormInput): GoalsForm {
  const shape = goalsFormSchema.shape;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(shape) as (keyof typeof shape)[]) {
    const r = shape[k].safeParse(values[k]);
    out[k] = r.success ? r.data : shape[k].parse(fallback[k]);
  }
  return out as GoalsForm;
}

export type ProfileGoals = {
  name: string | null;
  bodyWeightKg: number | null;
  proteinGoalG: number | null;
  waterGoalMl: number | null;
  dsaTarget: number | null;
  dsaTargetDate: string | null;
  dsaLanguage: string | null;
};

/** Form values from the stored profile (strings for the text inputs), defaults where empty. */
export function goalsFormValues(
  p: Partial<ProfileGoals> | undefined,
  extra: { proteinFactor: number; dsaSolvedBefore: number },
): GoalsFormInput {
  return {
    name: p?.name ?? '',
    bodyWeightKg: p?.bodyWeightKg != null ? String(p.bodyWeightKg) : '',
    proteinFactor: extra.proteinFactor,
    proteinGoalG: String(p?.proteinGoalG ?? goalDefaults.proteinGoalG),
    waterGoalMl: String(p?.waterGoalMl ?? goalDefaults.waterGoalMl),
    dsaTarget: String(p?.dsaTarget ?? goalDefaults.dsaTarget),
    dsaTargetDate: p?.dsaTargetDate ?? goalDefaults.dsaTargetDate,
    dsaLanguage: p?.dsaLanguage ?? goalDefaults.dsaLanguage,
    dsaSolvedBefore: String(extra.dsaSolvedBefore),
  };
}

/** The profile columns a valid form writes. */
export function profileFromForm(f: GoalsForm): ProfileGoals {
  return {
    name: f.name || null,
    bodyWeightKg: f.bodyWeightKg === '' ? null : f.bodyWeightKg,
    proteinGoalG: f.proteinGoalG,
    waterGoalMl: f.waterGoalMl,
    dsaTarget: f.dsaTarget,
    dsaTargetDate: f.dsaTargetDate,
    dsaLanguage: f.dsaLanguage,
  };
}

export type DailyTargets = { proteinGoalG: number; waterGoalMl: number; dsaTarget: number };

/** The goals to snapshot for a day: the profile's, defaults for anything not set yet. */
export function targetsFromProfile(p: Partial<ProfileGoals> | undefined): DailyTargets {
  return {
    proteinGoalG: p?.proteinGoalG ?? goalDefaults.proteinGoalG,
    waterGoalMl: p?.waterGoalMl ?? goalDefaults.waterGoalMl,
    dsaTarget: p?.dsaTarget ?? goalDefaults.dsaTarget,
  };
}

/**
 * The goals that applied on `day`: its own snapshot, else the latest one before it (days the app
 * was not opened carry the previous goal), else the earliest (days before the first snapshot).
 */
export function targetsOn<T extends { day: DayKey }>(snapshots: T[], day: DayKey): T | undefined {
  let before: T | undefined;
  let earliest: T | undefined;
  for (const s of snapshots) {
    if (s.day <= day && (!before || s.day > before.day)) before = s;
    if (!earliest || s.day < earliest.day) earliest = s;
  }
  return before ?? earliest;
}
