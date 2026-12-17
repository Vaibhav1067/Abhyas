import { strings } from '@/strings';

export type SplitMode = 'fixed_weekdays' | 'rotation';
export type DayKind = 'workout' | 'rest' | 'active_recovery';

export type SplitDay = {
  /** set once saved; keeps workouts linked to the same program day across edits */
  id?: string;
  name: string;
  kind: DayKind;
  /** 1 = Monday … 7 = Sunday in fixed mode; null in rotation */
  weekday: number | null;
};

export type Split = { name: string; mode: SplitMode; days: SplitDay[] };

export const MAX_ROTATION_DAYS = 14;
export const MAX_DAY_NAME = 40;

const s = strings.split.days;
const R = null; // a rest day in the preset tables below

export const PRESETS = [
  { key: 'ppl', mode: 'fixed_weekdays', days: [s.push, s.pull, s.legs, s.push, s.pull, s.legs, R] },
  {
    key: 'upperLower',
    mode: 'fixed_weekdays',
    days: [s.upper, s.lower, R, s.upper, s.lower, R, R],
  },
  {
    key: 'bro',
    mode: 'fixed_weekdays',
    days: [s.chest, s.back, s.shoulders, s.arms, s.legs, R, R],
  },
  {
    key: 'arnold',
    mode: 'fixed_weekdays',
    days: [s.chestBack, s.shouldersArms, s.legs, s.chestBack, s.shouldersArms, s.legs, R],
  },
  {
    key: 'fullBody',
    mode: 'fixed_weekdays',
    days: [s.fullBody, R, s.fullBody, R, s.fullBody, R, R],
  },
  { key: 'pplRotation', mode: 'rotation', days: [s.push, s.pull, s.legs, R] },
] as const satisfies readonly { key: string; mode: SplitMode; days: readonly (string | null)[] }[];

export type PresetKey = (typeof PRESETS)[number]['key'];

const restDay = (weekday: number | null): SplitDay => ({ name: s.rest, kind: 'rest', weekday });

export function presetSplit(key: PresetKey): Split {
  const p = PRESETS.find((x) => x.key === key) ?? PRESETS[0];
  const fixed = p.mode === 'fixed_weekdays';
  return {
    name: strings.split.presets[p.key],
    mode: p.mode,
    days: p.days.map((name, i) =>
      name === null
        ? restDay(fixed ? i + 1 : null)
        : { name, kind: 'workout', weekday: fixed ? i + 1 : null },
    ),
  };
}

/**
 * Switches the editor to a preset without orphaning saved days: existing day ids carry over by
 * position, so workouts stay linked. Re-tapping the selected preset changes nothing.
 */
export function applyPreset(current: Split, key: PresetKey): Split {
  const next = presetSplit(key);
  if (current.name === next.name) return current;
  return { ...next, days: next.days.map((d, i) => ({ ...d, id: current.days[i]?.id })) };
}

/**
 * Switch schedule mode, keeping names and ids where possible. To fixed: the first 7 days land on
 * Mon…Sun (missing days become rest); to rotation: the week in order.
 */
export function withMode(split: Split, mode: SplitMode): Split {
  if (mode === split.mode) return split;
  if (mode === 'rotation') {
    return { ...split, mode, days: split.days.map((d) => ({ ...d, weekday: null })) };
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = split.days[i];
    return d ? { ...d, weekday: i + 1 } : restDay(i + 1);
  });
  return { ...split, mode, days };
}

/** Rotation: append a workout day (up to the cap). */
export function addRotationDay(split: Split): Split {
  if (split.mode !== 'rotation' || split.days.length >= MAX_ROTATION_DAYS) return split;
  return {
    ...split,
    days: [...split.days, { name: s.day(split.days.length + 1), kind: 'workout', weekday: null }],
  };
}

export type SplitProblem = 'noName' | 'noWorkoutDay' | 'dayName' | 'week' | 'rotationLength';

/** Why a split cannot be saved, or null if it can. */
export function splitProblem(split: Split): SplitProblem | null {
  if (!split.name.trim()) return 'noName';
  if (split.days.some((d) => !d.name.trim() || d.name.length > MAX_DAY_NAME)) return 'dayName';
  if (split.mode === 'fixed_weekdays') {
    const weekdays = split.days.map((d) => d.weekday ?? 0).sort((a, b) => a - b);
    if (weekdays.join() !== '1,2,3,4,5,6,7') return 'week';
  } else if (
    split.days.length < 1 ||
    split.days.length > MAX_ROTATION_DAYS ||
    split.days.some((d) => d.weekday !== null)
  ) {
    return 'rotationLength';
  }
  if (!split.days.some((d) => d.kind !== 'rest')) return 'noWorkoutDay';
  return null;
}

/** Training days in a week: counted for fixed weekdays, averaged over the cycle for a rotation. */
export function trainingDaysPerWeek(split: Split): number {
  const active = split.days.filter((d) => d.kind !== 'rest').length;
  if (split.mode === 'fixed_weekdays' || split.days.length === 0) return active;
  return Math.round((7 * active) / split.days.length);
}

/** Days in display order: Mon…Sun for fixed weekdays, cycle order for a rotation. */
export const orderedDays = (split: Split): SplitDay[] =>
  split.mode === 'fixed_weekdays'
    ? [...split.days].sort((a, b) => (a.weekday ?? 0) - (b.weekday ?? 0))
    : split.days;

/** Standard plates (kg) for the plate calculator, with sensible counts for a commercial gym. */
export const STANDARD_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
export const DEFAULT_PLATE_COUNT = 4;
export const defaultPlates = (): { kg: number; count: number }[] =>
  STANDARD_PLATES.map((kg) => ({ kg, count: DEFAULT_PLATE_COUNT }));
