/**
 * The numbers of a workout: load, volume, e1RM, PRs, the overload hint, plates and warm-ups.
 * Pure; every kg is a plain number, rounded where it is shown.
 */

export type SetType = 'normal' | 'warmup' | 'drop' | 'failure';

export type SetLike = {
  setType: SetType;
  weightKg: number | null;
  perSide: boolean;
  addedOrAssistKg: number | null;
  reps: number | null;
  durationSec?: number | null;
  completed: boolean;
};

const EPS = 1e-6;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The weight moved in one rep. weight × reps lifts: the bar or both dumbbells (per-side × 2).
 * Bodyweight lifts: only the added (+) or assisted (−) kg, because body weight is not logged per set.
 */
export function setLoad(s: SetLike, type: string): number {
  if (type === 'bodyweight_reps') return s.addedOrAssistKg ?? 0;
  return (s.weightKg ?? 0) * (s.perSide ? 2 : 1);
}

/** Done, not a warm-up, with reps: what counts for volume and PRs (spec: warm-ups excluded). */
export const isWorkingDone = (s: SetLike) =>
  s.completed && s.setType !== 'warmup' && (s.reps ?? 0) > 0;

/** Epley: w × (1 + reps / 30). */
export const e1rm = (w: number, reps: number) => (reps > 0 && w > 0 ? w * (1 + reps / 30) : 0);

/** Σ load × reps over working sets; assisted (negative) loads add nothing. */
export function volume(sets: readonly SetLike[], type: string): number {
  return round2(
    sets
      .filter(isWorkingDone)
      .reduce((t, s) => t + Math.max(0, setLoad(s, type)) * (s.reps ?? 0), 0),
  );
}

export type PrFlags = { weight: boolean; e1rm: boolean; reps: boolean };
export const NO_PR: PrFlags = { weight: false, e1rm: false, reps: false };
export const anyPr = (f: PrFlags) => f.weight || f.e1rm || f.reps;

/**
 * Which records a set beats, against every earlier working set of the exercise. Ties are not
 * records; the first set ever has nothing to beat, so it is not one; "most reps" only counts at a
 * load done before (a new load is the heaviest-weight record's job). Timed and distance work has
 * no records here.
 */
export function prFlags(set: SetLike, prior: readonly SetLike[], type: string): PrFlags {
  if (!isWorkingDone(set) || (type !== 'weight_reps' && type !== 'bodyweight_reps')) return NO_PR;
  const before = prior.filter(isWorkingDone);
  if (!before.length) return NO_PR;
  const load = setLoad(set, type);
  const reps = set.reps ?? 0;
  const loads = before.map((p) => setLoad(p, type));
  const weight = load > Math.max(...loads) + EPS && load > 0;
  const best = Math.max(...before.map((p) => e1rm(setLoad(p, type), p.reps ?? 0)));
  const e1 = type === 'weight_reps' && e1rm(load, reps) > best + EPS;
  const sameLoad = before.filter((p) => Math.abs(setLoad(p, type) - load) < EPS);
  const repsPr = sameLoad.length > 0 && reps > Math.max(...sameLoad.map((p) => p.reps ?? 0));
  return { weight, e1rm: e1, reps: repsPr };
}

/**
 * Flags for a workout's sets in order: each set is judged against history plus the sets before it.
 * The first session of an exercise sets no records at all: there was nothing to beat yet.
 */
export function workoutPrs<T extends SetLike & { id: string }>(
  sets: readonly T[],
  history: readonly SetLike[],
  type: string,
): Map<string, PrFlags> {
  const out = new Map<string, PrFlags>();
  if (!history.some(isWorkingDone)) {
    for (const s of sets) out.set(s.id, NO_PR);
    return out;
  }
  const seen: SetLike[] = [...history];
  for (const s of sets) {
    out.set(s.id, prFlags(s, seen, type));
    if (isWorkingDone(s)) seen.push(s);
  }
  return out;
}

export type OverloadPrefs = { upperKg: number; lowerKg: number };

/**
 * Progressive overload (spec §7.2): if every working set last time reached the top of the rep
 * range, add the increment. Per-side (dumbbell) lifts go up one weight step per hand instead, since
 * +2.5 kg split over two hands is not a dumbbell that exists. Null = keep the weight.
 */
export function overloadKg(
  lastSets: readonly SetLike[],
  repMax: number | null,
  opts: { lower: boolean; prefs: OverloadPrefs; perSide: boolean; step: number },
): number | null {
  if (!repMax) return null;
  const working = lastSets.filter((s) => s.completed && s.setType !== 'warmup');
  if (!working.length || !working.every((s) => (s.reps ?? 0) >= repMax)) return null;
  if (opts.perSide) return opts.step;
  return opts.lower ? opts.prefs.lowerKg : opts.prefs.upperKg;
}

/**
 * What last time looked like at the same place: the n-th warm-up against the n-th warm-up, the
 * n-th working set against the n-th working set, so added warm-ups don't shift the PREVIOUS column.
 */
export function previousFor<T extends SetLike>(
  last: readonly T[],
  setType: SetType,
  indexInKind: number,
): T | null {
  const warm = setType === 'warmup';
  const same = last.filter((s) => s.completed && (s.setType === 'warmup') === warm);
  return same[indexInKind] ?? null;
}

const sameLoad = (a: SetLike, b: SetLike) =>
  a.weightKg === b.weightKg && a.addedOrAssistKg === b.addedOrAssistKg && a.perSide === b.perSide;

/**
 * The last session's working sets, with the ones it left out put back. A light day stops after
 * 60 / 70 of 60 / 70 / 80: the 80 comes from the session before, as long as the sets both have
 * carry the same weights (otherwise the older one is out of date). `sessions`: newest first.
 */
export function restoreSets<T extends SetLike>(
  sessions: readonly (readonly T[])[],
  target: number,
) {
  const working = (s: readonly T[]) => s.filter((x) => x.completed && x.setType !== 'warmup');
  let best = working(sessions[0] ?? []);
  if (!best.length) return best;
  for (const older of sessions.slice(1)) {
    if (best.length >= target) break;
    const prev = working(older);
    const shared = Math.min(prev.length, best.length);
    if (!shared || !best.slice(0, shared).every((s, i) => sameLoad(s, prev[i]))) break;
    best = [...best, ...prev.slice(best.length)];
  }
  return best;
}

/** Pre-filled working sets for a new session: last time's sets (the last one repeats), plus overload. */
export function prefillSets(
  last: readonly SetLike[],
  target: number,
  opts: { repMin: number | null; repMax: number | null; addKg: number | null; perSide: boolean },
): Pick<SetLike, 'weightKg' | 'reps' | 'perSide' | 'addedOrAssistKg' | 'durationSec'>[] {
  const working = last.filter((s) => s.completed && s.setType !== 'warmup');
  return Array.from({ length: Math.max(1, target) }, (_, i) => {
    const prev = working[Math.min(i, working.length - 1)];
    if (!prev) {
      return {
        weightKg: null,
        reps: opts.repMax ?? opts.repMin ?? null,
        perSide: opts.perSide,
        addedOrAssistKg: null,
        durationSec: null,
      };
    }
    const add = opts.addKg ?? 0;
    return {
      weightKg: prev.weightKg != null ? round2(prev.weightKg + add) : null,
      // after an overload step, start again from the bottom of the range
      reps: add && opts.repMin ? opts.repMin : prev.reps,
      perSide: prev.perSide,
      addedOrAssistKg: prev.addedOrAssistKg,
      durationSec: prev.durationSec ?? null,
    };
  });
}

export const BAR_KG = 20;
type Plate = { kg: number; count: number };

/** Work in 0.025 kg units so 1.25 kg plates and 0.625 kg half-steps per side add exactly. */
const U = 40;

/**
 * For every per-side amount up to `maxSide` (in 1/U kg units): the fewest plates that make it,
 * using each plate size at most floor(count / 2) times (one of each pair goes on each side).
 * A 0/1 pass per available pair turns it into a bounded knapsack.
 */
function sideTable(maxSide: number, plates: readonly Plate[]): (number[] | null)[] {
  const n = Math.max(0, Math.round(maxSide * U));
  const best = new Array<number>(n + 1).fill(Infinity);
  const from = new Array<number[] | null>(n + 1).fill(null);
  best[0] = 0;
  from[0] = [];
  const sizes = plates.filter((p) => p.kg > 0 && p.count >= 2).sort((a, b) => b.kg - a.kg);
  for (const p of sizes) {
    const unit = Math.round(p.kg * U);
    for (let k = 0; k < Math.floor(p.count / 2); k++) {
      for (let a = n; a >= unit; a--) {
        if (best[a - unit] + 1 < best[a]) {
          best[a] = best[a - unit] + 1;
          from[a] = [...from[a - unit]!, p.kg];
        }
      }
    }
  }
  return from;
}

export type PlateLoad =
  | { ok: true; perSide: number[] }
  /** below: the nearest loadable total under the target (≥ bar); above: the nearest over it */
  | { ok: false; below: number | null; above: number | null };

/** How far past the target to look for the next loadable weight, per side. */
const SEARCH_SIDE_KG = 30;

/** Plates per side for a barbell total (20 kg bar), or the nearest weights that can be loaded. */
export function plateLoad(total: number, plates: readonly Plate[], bar = BAR_KG): PlateLoad {
  const side = Math.round(((total - bar) / 2) * U);
  const table = sideTable(Math.max(0, side) / U + SEARCH_SIDE_KG, plates);
  const kg = (units: number) => round2(bar + (2 * units) / U);
  if (side >= 0 && table[side])
    return { ok: true, perSide: [...table[side]!].sort((a, b) => b - a) };
  let below: number | null = null;
  for (let a = Math.min(side - 1, table.length - 1); a >= 0; a--) {
    if (table[a]) {
      below = kg(a);
      break;
    }
  }
  let above: number | null = null;
  for (let a = Math.max(0, side + 1); a < table.length; a++) {
    if (table[a]) {
      above = kg(a);
      break;
    }
  }
  return { ok: false, below, above };
}

/** The loadable total nearest to `total` (ties go down), at least the bar. */
export function nearestLoadable(total: number, plates: readonly Plate[], bar = BAR_KG): number {
  if (total <= bar) return bar;
  const r = plateLoad(total, plates, bar);
  if (r.ok) return round2(total);
  if (r.below === null) return r.above ?? bar;
  if (r.above === null) return r.below;
  return total - r.below <= r.above - total ? r.below : r.above;
}

const roundTo = (n: number, step: number) => round2(Math.round(n / step) * step);

export type WarmupSet = { weightKg: number; reps: number };

/** Spec ramp: bar × 10, 40 % × 8, 60 % × 5, 80 % × 2. */
const RAMP: [pct: number, reps: number][] = [
  [0, 10],
  [0.4, 8],
  [0.6, 5],
  [0.8, 2],
];

/**
 * Warm-up sets for a working weight, rounded to what can actually be loaded (barbell: plates on a
 * 20 kg bar; otherwise the weight step). Weights at or above the working weight, and repeats, are
 * dropped, so a light working set gets a short ramp, or none.
 */
export function warmupSets(
  working: number,
  opts: { barbell: boolean; plates: readonly Plate[]; step: number },
): WarmupSet[] {
  if (!(working > 0)) return [];
  const out: WarmupSet[] = [];
  for (const [pct, reps] of RAMP) {
    const raw = pct === 0 ? (opts.barbell ? BAR_KG : 0) : working * pct;
    const w = opts.barbell ? nearestLoadable(raw, opts.plates) : roundTo(raw, opts.step);
    if (w <= 0 || w >= working - EPS) continue;
    if (out.some((s) => Math.abs(s.weightKg - w) < EPS)) continue;
    out.push({ weightKg: w, reps });
  }
  return out;
}

/**
 * Supersets alternate: A1 → B1 → A2 → B2, with one rest after each round. After ticking round
 * `round` of an exercise, rest only if no later exercise in the group still has that round to do.
 */
export function restAfterTick(
  group: readonly { id: string; rounds: readonly boolean[] }[],
  exerciseId: string,
  round: number,
): boolean {
  const at = group.findIndex((e) => e.id === exerciseId);
  if (at < 0) return true;
  return !group.slice(at + 1).some((e) => round < e.rounds.length && !e.rounds[round]);
}

export type SummaryExercise = {
  type: string;
  primaryMuscle: string;
  sets: readonly (SetLike & { isPrWeight: boolean; isPrE1rm: boolean; isPrReps: boolean })[];
};

/** The finish card: minutes, working sets, volume, PR count (one per exercise), muscles hit. */
export function workoutSummary(
  exercises: readonly SummaryExercise[],
  startedAt: number,
  endedAt: number,
) {
  const done = exercises.filter((e) => e.sets.some(isWorkingDone));
  return {
    minutes: Math.max(0, Math.round((endedAt - startedAt) / 60000)),
    sets: exercises.reduce((t, e) => t + e.sets.filter(isWorkingDone).length, 0),
    volumeKg: round2(exercises.reduce((t, e) => t + volume(e.sets, e.type), 0)),
    prs: done.filter((e) => e.sets.some((s) => s.isPrWeight || s.isPrE1rm || s.isPrReps)).length,
    muscles: [...new Set(done.map((e) => e.primaryMuscle))],
  };
}

/** "60 × 10", "+10 × 8", "−20 × 6", "45 s": how a set reads in PREVIOUS and summaries. */
export function formatSet(s: SetLike, type: string): string {
  const kg = (n: number) => String(round2(n));
  if (type === 'duration' || type === 'distance_duration') {
    return s.durationSec != null ? `${s.durationSec} s` : '–';
  }
  if (type === 'bodyweight_reps') {
    const a = s.addedOrAssistKg ?? 0;
    const load = a > 0 ? `+${kg(a)}` : a < 0 ? `−${kg(-a)}` : 'BW';
    return `${load} × ${s.reps ?? 0}`;
  }
  return `${kg(s.weightKg ?? 0)} × ${s.reps ?? 0}`;
}
