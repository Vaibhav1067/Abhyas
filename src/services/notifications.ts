/**
 * Local notifications: permission, channels, and the timers' "rest is over" and "focus phase is
 * over"; services/reminders schedules the reminders. Every call is best-effort: a refused permission
 * or a missing native module never breaks logging, the in-app timer still runs.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { FocusPhase } from '@/domain/focus';
import { strings } from '@/strings';

export const CHANNELS = {
  rest: 'rest-timer',
  focus: 'focus-timer',
  reminder: 'reminders',
} as const;
type Kind = keyof typeof CHANNELS;
type TimerKind = Exclude<Kind, 'reminder'>;
const CHANNEL_NAMES: Record<Kind, string> = {
  rest: strings.notify.restChannel,
  focus: strings.focus.channel,
  reminder: strings.reminders.channel,
};

// a timer notification while the app is open would only repeat the timer on screen
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const kind = n.request.content.data?.kind;
    const show = kind !== 'rest' && kind !== 'focus';
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

const channelReady: Partial<Record<Kind, Promise<unknown>>> = {};
export function ensureChannel(kind: Kind) {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady[kind] ??= Notifications.setNotificationChannelAsync(CHANNELS[kind], {
    name: CHANNEL_NAMES[kind],
    ...(kind === 'reminder'
      ? // eslint-disable-next-line import/namespace -- re-exported enum the import plugin can't resolve; tsc checks it
        { importance: Notifications.AndroidImportance.DEFAULT }
      : {
          // eslint-disable-next-line import/namespace -- as above
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 120, 250],
        }),
  });
  return channelReady[kind];
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());
/** Calls `fn` when the user answered the permission prompt, or everything scheduled was cancelled. */
export function onNotificationsChanged(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** `ask` = the system prompt can still be shown; `blocked` = only system settings can allow it. */
export type Permission = 'granted' | 'ask' | 'blocked';
export async function getPermission(): Promise<Permission> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'ask' : 'blocked';
}

/** Asks once (Android 13+ and iOS); true if notifications may be shown. */
export async function ensurePermission(): Promise<boolean> {
  try {
    const current = await getPermission();
    if (current !== 'ask') return current === 'granted';
    const { granted } = await Notifications.requestPermissionsAsync();
    changed();
    return granted;
  } catch (e) {
    console.warn('[notifications] permission failed', e);
    return false;
  }
}

/** Schedules a timer's end for an instant; returns its id, or null if it couldn't be scheduled. */
async function scheduleEnd(
  kind: TimerKind,
  endsAt: number,
  title: string,
  body: string,
): Promise<string | null> {
  try {
    if (!(await ensurePermission())) return null;
    await ensureChannel(kind);
    return await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { kind } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endsAt,
        channelId: CHANNELS[kind],
      },
    });
  } catch (e) {
    console.warn('[notifications] schedule failed', e);
    return null;
  }
}

export const scheduleRestEnd = (endsAt: number) =>
  scheduleEnd('rest', endsAt, strings.workout.restOverTitle, strings.workout.restOverBody);

/** `phase` = the one that is ending. */
export const scheduleFocusEnd = (endsAt: number, phase: FocusPhase) =>
  scheduleEnd('focus', endsAt, strings.focus.overTitle[phase], strings.focus.overBody[phase]);

export async function cancelNotification(id: string | null) {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch (e) {
    console.warn('[notifications] cancel failed', e);
  }
}

/**
 * After a reset or restore: nothing scheduled for the old data may still fire. The reminders are then
 * planned again from the new data (useReminderSync listens).
 */
export async function cancelAllNotifications() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {
    console.warn('[notifications] cancel all failed', e);
  }
  changed();
}
