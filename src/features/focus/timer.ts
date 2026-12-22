/**
 * The running focus timer: every change goes through here. The database part (save the finished
 * session, store the next state) runs in one synchronous step, so no other tap can land in the
 * middle. Notifications follow in a queue and check the stored state again once the OS answers.
 */
import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import {
  finishedSession,
  type FocusLink,
  type FocusState,
  focusView,
  nextPhase,
  pauseFocus,
  resumeFocus,
  startFocus,
} from '@/domain/focus';
import { readSetting } from '@/domain/settings';
import { setSetting } from '@/features/settings/ops';
import { cancelNotification, scheduleFocusEnd } from '@/services/notifications';
import { newId } from '@/utils/ids';

import { linkSession, saveSession } from './ops';

const stored = <K extends 'focusTimer' | 'focusConfig'>(key: K) =>
  readSetting(
    key,
    db.select().from(schema.settings).where(eq(schema.settings.key, key)).get()?.value,
  );

let chain: Promise<void> = Promise.resolve();
const queue = (job: () => Promise<void>) => {
  chain = chain.then(job).catch((e: unknown) => console.warn('[focus] notification failed', e));
};

/** Schedules the end of the stored phase, unless it is paused, over or already scheduled. */
async function scheduleEnd() {
  const s = stored('focusTimer');
  if (!s || s.notificationId) return;
  const { status, endsAt } = focusView(s, Date.now());
  if (status !== 'running' || endsAt == null) return;
  const notificationId = await scheduleFocusEnd(endsAt, s.phase);
  // paused, skipped or finished while the OS (or the permission dialog) took its time?
  const latest = stored('focusTimer');
  if (latest?.id === s.id && focusView(latest, Date.now()).endsAt === endsAt)
    setSetting(db, 'focusTimer', { ...latest, notificationId });
  else await cancelNotification(notificationId);
}

/** Leaving a phase saves what it earned before the next state is stored; saving twice is harmless. */
function change(step: (s: FocusState | null, now: number) => FocusState | null) {
  const now = Date.now();
  const before = stored('focusTimer');
  const after = step(before, now);
  if (after === before) return;
  if (before && after?.id !== before.id) {
    const session = finishedSession(before, now);
    if (session) saveSession(db, session);
  }
  setSetting(db, 'focusTimer', after);
  const stale = before?.notificationId;
  if (stale && after?.notificationId !== stale) queue(() => cancelNotification(stale));
  queue(scheduleEnd);
}

const DOUBLE_TAP_MS = 400;
let lastTapAt = 0;
/** The second half of a double tap would act on the new state: pause what was just started. */
function tap(step: Parameters<typeof change>[0]) {
  if (Math.abs(Date.now() - lastTapAt) < DOUBLE_TAP_MS) return;
  change(step);
  lastTapAt = Date.now();
}

export const startTimer = (link: FocusLink | null) =>
  tap((s, now) => s ?? startFocus(stored('focusConfig'), now, newId(), link));
export const pauseTimer = () => tap((s, now) => s && pauseFocus(s, now));
export const resumeTimer = () => tap((s, now) => s && resumeFocus(s, now));
/** Continue after a phase ran out, or skip the rest of it. */
export const nextTimer = () =>
  tap((s, now) => s && nextPhase(s, stored('focusConfig'), now, newId()));
export const finishTimer = () => tap(() => null);
export function linkTimer(link: FocusLink | null) {
  change((s) => s && { ...s, link });
  // a phase that ran out is saved already: the link belongs to that session
  const s = stored('focusTimer');
  if (s) linkSession(db, s.id, link);
}

let resumed = false;

/**
 * Saves a focus phase that ran out, however long ago. The timer then waits for the user. The first
 * call also schedules the end of a phase whose app was killed before the OS returned its id.
 */
export function settleTimer() {
  const s = stored('focusTimer');
  const now = Date.now();
  if (!resumed) {
    resumed = true;
    queue(scheduleEnd);
  }
  if (!s || focusView(s, now).status !== 'done') return;
  // Android may deliver the alarm minutes late: once the app has shown the end, it is old news
  queue(() => cancelNotification(s.notificationId));
  const session = finishedSession(s, now);
  if (session) saveSession(db, session);
}
