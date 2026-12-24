/** The week on Train as a trail: one stop per day, linked where two sessions in a row got done. */
import type { DayKey } from '@/utils/dates';

import type { Planned } from './schedule';

export type TrailState = 'done' | 'planned' | 'rest';

export type TrailDay = {
  date: DayKey;
  /** the split day's name; empty when nothing is planned */
  name: string;
  state: TrailState;
  today: boolean;
  /** this day and the next one are both done: the link between them is solid */
  linked: boolean;
};

/** `planOn` is null without a split. A workout done on a rest day still counts as done. */
export function weekTrail(
  week: readonly DayKey[],
  today: DayKey,
  done: ReadonlySet<DayKey>,
  planOn: (date: DayKey) => Planned | null,
): TrailDay[] {
  return week.map((date, i) => {
    const plan = planOn(date);
    const isDone = done.has(date);
    const next = week[i + 1];
    return {
      date,
      name: plan && plan.kind !== 'none' ? (plan.day?.name ?? '') : '',
      state: isDone ? 'done' : plan?.kind === 'day' ? 'planned' : 'rest',
      today: date === today,
      linked: isDone && next !== undefined && done.has(next),
    };
  });
}
