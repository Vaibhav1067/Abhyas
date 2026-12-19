/**
 * Quick log (spec §7.2.1 C): one line like "4 × 10 @ 50 kg" becomes sets. Pure.
 * Accepts ×, x, X or * between sets and reps; "@" optional before the load; "kg" optional;
 * a decimal comma; a rep range ("8-10", logged as its lower end, so a range never inflates a record);
 * bodyweight lines with no load ("3x12") or an added / assisted load ("3x8 +10 kg", "3x6 -20").
 */

export type QuickLog = {
  sets: number;
  reps: number;
  /** absolute load (weight × reps lifts); null when none was given */
  weightKg: number | null;
  /** signed bodyweight load: +10 added, −20 assisted; null when none was given */
  addedKg: number | null;
};

export const QUICK_MAX_SETS = 20;

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
// a rep range has no space before its dash ("8-10"); "6 -20" is 6 reps assisted by 20 kg
const RE = new RegExp(
  String.raw`^(\d{1,2})\s*[x×*]\s*(\d{1,3})(?:[-–]\s*(\d{1,3}))?(?:\s*@?\s*([+\-−])?\s*${NUM}\s*(?:kgs?)?)?$`,
  'i',
);

const num = (s: string) => Number(s.replace(',', '.'));

/** The parsed line, or null if it isn't one (or a number is out of range). */
export function parseQuickLog(input: string): QuickLog | null {
  const m = RE.exec(input.trim().replace(/\s+/g, ' '));
  if (!m) return null;
  const [, setsS, repsS, repsTop, sign, loadS] = m;
  const sets = Number(setsS);
  const reps = Number(repsS);
  if (sets < 1 || sets > QUICK_MAX_SETS || reps < 1 || reps > 100) return null;
  if (repsTop !== undefined && Number(repsTop) < reps) return null;
  const load = loadS === undefined ? null : num(loadS);
  if (load !== null && !(load >= 0 && load <= 1000)) return null;
  if (sign) {
    const signed = sign === '+' ? load! : -load!;
    return { sets, reps, weightKg: null, addedKg: signed };
  }
  return { sets, reps, weightKg: load, addedKg: null };
}

export type QuickSet = {
  setType: 'normal';
  weightKg: number | null;
  perSide: boolean;
  addedOrAssistKg: number | null;
  reps: number;
};

/**
 * The sets a quick log makes for an exercise type, or null if the line doesn't fit it: a lift
 * needs a plain load ("+10" is only for bodyweight moves), timed moves aren't quick-logged. For a
 * dumbbell lift the typed load is per hand, as the set rows show it.
 */
export function quickSets(q: QuickLog, type: string, perSide: boolean): QuickSet[] | null {
  let row: QuickSet;
  if (type === 'weight_reps') {
    if (q.weightKg === null) return null;
    row = { setType: 'normal', weightKg: q.weightKg, perSide, addedOrAssistKg: null, reps: q.reps };
  } else if (type === 'bodyweight_reps') {
    const added = q.addedKg ?? q.weightKg;
    row = {
      setType: 'normal',
      weightKg: null,
      perSide: false,
      addedOrAssistKg: added || null,
      reps: q.reps,
    };
  } else return null;
  return Array.from({ length: q.sets }, () => ({ ...row }));
}
