/** Which set comes next in a live workout. Derived from the sets alone, so a killed app resumes right. */
import type { SetType } from './lifting';

export type FlowExercise = {
  id: string;
  supersetGroup: number | null;
  sets: readonly { id: string; setType: SetType; completed: boolean }[];
};

export type FlowSet = { exerciseId: string; setId: string };

/**
 * Open warm-ups first, then the first undone round of the group: A1 → B1 → A2 → B2. An exercise out
 * of sets is passed over.
 */
function nextInRounds(group: readonly FlowExercise[]): FlowSet | null {
  for (const e of group) {
    const warmup = e.sets.find((s) => s.setType === 'warmup' && !s.completed);
    if (warmup) return { exerciseId: e.id, setId: warmup.id };
  }
  const working = group.map((e) => ({
    id: e.id,
    sets: e.sets.filter((s) => s.setType !== 'warmup'),
  }));
  const rounds = Math.max(0, ...working.map((e) => e.sets.length));
  for (let r = 0; r < rounds; r++) {
    for (const e of working) {
      const s = e.sets[r];
      if (s && !s.completed) return { exerciseId: e.id, setId: s.id };
    }
  }
  return null;
}

/**
 * The next undone set after ticking one of `after` (a workout-exercise id): the rest of its superset
 * or of its own sets, then later exercises, then earlier ones left open. Null when all are done.
 * Without `after`, or once it is gone from the list, the search starts at the top.
 */
export function nextSet(exercises: readonly FlowExercise[], after?: string): FlowSet | null {
  const at = Math.max(
    0,
    exercises.findIndex((e) => e.id === after),
  );
  for (const e of [...exercises.slice(at), ...exercises.slice(0, at)]) {
    const next = nextInRounds(
      e.supersetGroup === null ? [e] : exercises.filter((x) => x.supersetGroup === e.supersetGroup),
    );
    if (next) return next;
  }
  return null;
}
