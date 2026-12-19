/**
 * Local notifications. Milestone 4 only needs "rest is over"; Milestone 7 adds the reminder
 * scheduler here. Every call is best-effort: a refused permission or a missing native module
 * never breaks logging, the in-app timer still runs.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { strings } from '@/strings';

const REST_CHANNEL = 'rest-timer';
const REST_KIND = 'rest';

// a rest notification while the app is open would only repeat the timer on screen
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const show = n.request.content.data?.kind !== REST_KIND;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

let channelReady: Promise<unknown> | null = null;
function ensureChannel() {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady ??= Notifications.setNotificationChannelAsync(REST_CHANNEL, {
    name: strings.notify.restChannel,
    // eslint-disable-next-line import/namespace -- re-exported enum the import plugin can't resolve; tsc checks it
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 120, 250],
  });
  return channelReady;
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

/** Schedules "rest is over" for an instant; returns its id, or null if it couldn't be scheduled. */
export async function scheduleRestEnd(endsAt: number): Promise<string | null> {
  try {
    if (!(await ensurePermission())) return null;
    await ensureChannel();
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: strings.workout.restOverTitle,
        body: strings.workout.restOverBody,
        data: { kind: REST_KIND },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endsAt,
        channelId: REST_CHANNEL,
      },
    });
  } catch (e) {
    console.warn('[notifications] schedule failed', e);
    return null;
  }
}

export async function cancelNotification(id: string | null) {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch (e) {
    console.warn('[notifications] cancel failed', e);
  }
}
