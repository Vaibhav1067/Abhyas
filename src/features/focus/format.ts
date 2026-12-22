import type { FocusPhase, FocusView } from '@/domain/focus';
import { formatMinutes } from '@/domain/settings';
import { logTitle } from '@/features/code/format';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { strings } from '@/strings';
import type { DayKey } from '@/utils/dates';

import type { SessionRow } from './repo';

const f = strings.focus;

/** "Focus", "Focus · paused", "Focus done." */
export const phaseLabel = (phase: FocusPhase, status: FocusView['status']) =>
  status === 'done'
    ? f.overTitle[phase]
    : status === 'paused'
      ? f.paused(f.phase[phase])
      : f.phase[phase];

/** Remaining ms rounded up to a second, so 0:00 only shows once the phase is over. */
export const timeLeft = (v: FocusView) => Math.ceil(v.remainingMs / 1000) * 1000;

/** What a session was linked to, or just "Focus". */
export const sessionTitle = (s: SessionRow) =>
  s.taskTitle ??
  (s.problemTitle != null
    ? logTitle({ title: s.problemTitle, lcNumber: s.problemNumber })
    : f.unlinked);

/** "Today · 09:05 · 25 min" */
export function sessionSubtitle(s: SessionRow, today: DayKey): string {
  const at = new Date(s.startedAt);
  const time = formatMinutes(at.getHours() * 60 + at.getMinutes());
  return `${dayLabel(s.day, today)} · ${time} · ${f.minutes(s.minutes)}`;
}
