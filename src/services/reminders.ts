/** Keeps the phone's scheduled reminders equal to the plan from domain/reminders. */
import * as Notifications from 'expo-notifications';

import type { Reminder } from '@/domain/reminders';

import { CHANNELS, ensureChannel, getPermission } from './notifications';

const KIND = 'reminder';

let next: Reminder[] | null = null;
let running: Promise<void> | null = null;

/**
 * Makes `plan` the scheduled reminders. One run at a time; while one is running only the newest plan
 * waits. Never throws and never asks for permission.
 */
export function syncReminders(plan: Reminder[]): Promise<void> {
  next = plan;
  running ??= drain();
  return running;
}

async function drain() {
  while (next) {
    const plan = next;
    next = null;
    try {
      await apply(plan);
    } catch (e) {
      console.warn('[reminders] sync failed', e);
    }
  }
  // no await since the last check of `next`, so a new plan can't slip in between
  running = null;
}

/**
 * Compares with what the system really holds, so an unchanged plan schedules nothing, a run that
 * failed halfway is completed by the next one, and the timers' notifications are never touched.
 */
async function apply(plan: Reminder[]) {
  const scheduled = new Map(
    (await Notifications.getAllScheduledNotificationsAsync())
      .filter((n) => n.content.data?.kind === KIND)
      .map((n) => [n.identifier, n.content.data?.sig]),
  );
  const wanted = new Set(plan.map((r) => idOf(r)));
  for (const id of scheduled.keys())
    if (!wanted.has(id)) await Notifications.cancelScheduledNotificationAsync(id);

  const missing = plan.filter((r) => scheduled.get(idOf(r)) !== sigOf(r));
  if (!missing.length || (await getPermission()) !== 'granted') return;
  await ensureChannel(KIND);
  for (const r of missing) {
    if (r.at <= Date.now()) continue;
    // the same identifier replaces the earlier version
    await Notifications.scheduleNotificationAsync({
      identifier: idOf(r),
      content: {
        title: r.title,
        body: r.body,
        data: { kind: KIND, route: r.route, sig: sigOf(r) },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        channelId: CHANNELS[KIND],
      },
    });
  }
}

const idOf = (r: Reminder) => `${KIND}:${r.key}`;
const sigOf = (r: Reminder) => JSON.stringify([r.at, r.title, r.body, r.route]);
