import { strings } from '@/strings';

import {
  formatSet,
  isWorkingDone,
  type SetLike,
  setLoad,
  type SummaryExercise,
  volume,
} from './lifting';

/** The printed workout receipt: one line per exercise, in the units that exercise is done in. Pure. */

export type ReceiptExercise = SummaryExercise & { id: string; name: string };

export type ReceiptLine = {
  id: string;
  name: string;
  /** "4 × 8 · 60 kg", "4 sets · top 60 × 8", "3 × 45 s"; empty when the sets hold no numbers */
  detail: string;
  /** null when nothing was moved: the line then prints no kg */
  volumeKg: number | null;
  isPr: boolean;
  /** working sets; a line of warm-ups only has none */
  sets: number;
  muscle: string;
};

const r = strings.receipt;

const isTimed = (type: string) => type === 'duration' || type === 'distance_duration';

/** `isWorkingDone` asks for reps, which a plank has none of: timed sets count by their seconds. */
const counts = (s: SetLike, type: string) =>
  isTimed(type) ? s.completed && (s.durationSec ?? 0) > 0 : isWorkingDone(s);

/** " per side" keeps the sum honest: 4 × 10 · 20 kg per side really is 1600 kg. */
const side = (s: SetLike, type: string) =>
  s.perSide && type !== 'bodyweight_reps' ? ` ${strings.workout.perSide.toLowerCase()}` : '';

/** "60 kg", "20 kg per side", "+10 kg", "−20 kg"; empty when only the body was moved. */
function loadText(s: SetLike, type: string): string {
  const load = setLoad(s, type);
  if (load === 0) return '';
  if (type !== 'bodyweight_reps') return r.kg(String(s.weightKg)) + side(s, type);
  return `${load > 0 ? '+' : '−'}${r.kg(String(Math.abs(load)))}`;
}

function topText(s: SetLike, type: string): string {
  if (isTimed(type)) return formatSet(s, type);
  if (setLoad(s, type) === 0) return strings.workout.spokenReps(s.reps ?? 0);
  return formatSet(s, type) + side(s, type);
}

function detailOf(sets: readonly SetLike[], type: string): string {
  if (!sets.length) return '';
  const timed = isTimed(type);
  // what makes one set better than another: seconds, or load and then reps
  const rank = (s: SetLike) => (timed ? [s.durationSec ?? 0, 0] : [setLoad(s, type), s.reps ?? 0]);
  const top = sets.reduce((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return y[0] > x[0] || (y[0] === x[0] && y[1] > x[1]) ? b : a;
  });
  const same = sets.every((s) => {
    const [x, y] = [rank(s), rank(top)];
    return x[0] === y[0] && x[1] === y[1] && s.perSide === top.perSide;
  });
  if (!same) return r.mixed(sets.length, topText(top, type));
  if (timed) return `${sets.length} × ${formatSet(top, type)}`;
  return r.same(sets.length, top.reps ?? 0, loadText(top, type));
}

/** One line per exercise with a completed set, in workout order. */
export function receiptLines(exercises: readonly ReceiptExercise[]): ReceiptLine[] {
  return exercises
    .filter((e) => e.sets.some((s) => s.completed))
    .map((e) => {
      const working = e.sets.filter((s) => s.setType !== 'warmup' && counts(s, e.type));
      const warm = e.sets.filter((s) => s.setType === 'warmup' && s.completed);
      const warmOnly = !working.length && warm.length > 0;
      return {
        id: e.id,
        name: e.name,
        detail: warmOnly
          ? [strings.workout.setTypeNames.warmup, detailOf(warm, e.type)]
              .filter(Boolean)
              .join(' · ')
          : detailOf(working, e.type),
        volumeKg: volume(e.sets, e.type) || null,
        isPr: e.sets.some((s) => s.isPrWeight || s.isPrE1rm || s.isPrReps),
        sets: working.length,
        muscle: e.primaryMuscle,
      };
    });
}

/**
 * Sets and muscles added up from the lines, so the bottom of the receipt agrees with the top:
 * `workoutSummary` leaves timed sets without reps out of both.
 */
export function receiptTotals(lines: readonly ReceiptLine[]) {
  const worked = lines.filter((l) => l.sets > 0);
  return {
    sets: worked.reduce((t, l) => t + l.sets, 0),
    muscles: [...new Set(worked.map((l) => l.muscle))],
  };
}
