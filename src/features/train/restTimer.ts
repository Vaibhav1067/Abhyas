/**
 * The rest timer: an end time in the settings table (survives a killed app, spec §12) plus a
 * scheduled "rest is over" notification. Changes run one after another so a quick ±15 never
 * leaves an old notification behind.
 */
import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { readSetting } from '@/domain/settings';
import { setSetting } from '@/features/settings/ops';
import { cancelNotification, scheduleRestEnd } from '@/services/notifications';

let chain: Promise<void> = Promise.resolve();
const queue = (job: () => Promise<void>) => {
  chain = chain.then(job).catch((e: unknown) => console.warn('[rest] failed', e));
  return chain;
};

const current = () =>
  readSetting(
    'restTimer',
    db.select().from(schema.settings).where(eq(schema.settings.key, 'restTimer')).get()?.value,
  );

/** Shortest and longest rest the ± buttons allow. */
const MIN_SEC = 5;
const MAX_SEC = 15 * 60;

export function startRest(seconds: number) {
  return queue(async () => {
    await cancelNotification(current()?.notificationId ?? null);
    const totalSec = Math.min(MAX_SEC, Math.max(MIN_SEC, Math.round(seconds)));
    const endsAt = Date.now() + totalSec * 1000;
    // the timer shows at once; the notification id follows when the OS returns it
    setSetting(db, 'restTimer', { endsAt, totalSec, notificationId: null });
    const notificationId = await scheduleRestEnd(endsAt);
    if (current()?.endsAt === endsAt) {
      setSetting(db, 'restTimer', { endsAt, totalSec, notificationId });
    } else {
      await cancelNotification(notificationId);
    }
  });
}

export function adjustRest(deltaSec: number) {
  return queue(async () => {
    const t = current();
    if (!t) return;
    const now = Date.now();
    const left = Math.max(0, t.endsAt - now) / 1000 + deltaSec;
    await cancelNotification(t.notificationId);
    if (left <= 0) {
      setSetting(db, 'restTimer', null);
      return;
    }
    const endsAt = now + Math.min(MAX_SEC, left) * 1000;
    const totalSec = Math.max(1, Math.round(t.totalSec + deltaSec));
    setSetting(db, 'restTimer', { endsAt, totalSec, notificationId: null });
    const notificationId = await scheduleRestEnd(endsAt);
    if (current()?.endsAt === endsAt) {
      setSetting(db, 'restTimer', { endsAt, totalSec, notificationId });
    } else {
      await cancelNotification(notificationId);
    }
  });
}

export function stopRest() {
  return queue(async () => {
    const t = current();
    if (!t) return;
    setSetting(db, 'restTimer', null);
    // already fired if the time is up; cancelling then is a harmless no-op
    await cancelNotification(t.notificationId);
  });
}
