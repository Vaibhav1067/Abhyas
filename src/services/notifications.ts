/**
 * Local notifications: "rest is over" and "focus phase is over"; Milestone 7 adds the reminder
 * scheduler here. Every call is best-effort: a refused permission or a missing native module
 * never breaks logging, the in-app timer still runs.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { FocusPhase } from '@/domain/focus';
import { strings } from '@/strings';

const CHANNELS = { rest: 'rest-timer', focus: 'focus-timer' } as const;
type TimerKind = keyof typeof CHANNELS;

// a timer notification while the app is open would only repeat the timer on screen
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const show = !(String(n.request.content.data?.kind) in CHANNELS);
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

const channelReady: Partial<Record<TimerKind, Promise<unknown>>> = {};
function ensureChannel(kind: TimerKind) {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady[kind] ??= Notifications.setNotificationChannelAsync(CHANNELS[kind], {
    name: kind === 'rest' ? strings.notify.restChannel : strings.focus.channel,
    // eslint-disable-next-line import/namespace -- re-exported enum the import plugin can't resolve; tsc checks it
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 120, 250],
  });
  return channelReady[kind];
}

/** Asks once (Android 13+ and iOS); true if notifications may be shown. */
export async function ensurePermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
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

/** After a reset or restore: nothing scheduled for the old data may still fire. */
export async function cancelAllNotifications() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {
    console.warn('[notifications] cancel all failed', e);
  }
}
