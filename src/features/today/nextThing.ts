import { type BriefInput, type BriefPart, briefParts } from '@/domain/today';

const NOTHING: BriefInput = {
  session: null,
  proteinLeftG: null,
  dsa: null,
  due: null,
  habitsLeft: null,
};

/**
 * The one thing to do next, in the brief's own words: the tiles below have the rest. A running
 * workout first, then what has a deadline, then the session, food, problems and habits.
 */
export function nextThing(v: BriefInput): BriefPart[] {
  const { session, proteinLeftG, dsa, due, habitsLeft } = v;
  const one = (): Partial<BriefInput> => {
    if (session === 'running') return { session };
    if (due) return { due };
    if (session !== null && typeof session === 'object') return { session };
    if (proteinLeftG) return { proteinLeftG };
    if (dsa && dsa.left > 0) return { dsa: { ...dsa, reviews: 0 } };
    if (dsa && dsa.reviews > 0) return { dsa };
    if (habitsLeft) return { habitsLeft };
    // nothing is open: how the day stands
    return { session };
  };
  return briefParts({ ...NOTHING, ...one() });
}
