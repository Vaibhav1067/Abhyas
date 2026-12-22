import * as Notifications from 'expo-notifications';
import { type Href, router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { isReminderRoute, planReminders } from '@/domain/reminders';
import { onNotificationsChanged } from '@/services/notifications';
import { syncReminders } from '@/services/reminders';
import { useToday } from '@/utils/useToday';

import { onReminderDataChange, readReminderData } from './repo';

/** Long enough to gather a burst of taps or a whole restore into one run. */
const DEBOUNCE_MS = 1500;

function sync() {
  try {
    const now = Date.now();
    void syncReminders(planReminders(readReminderData(now), now));
  } catch (e) {
    console.warn('[reminders] plan failed', e);
  }
}

/**
 * Mounted once at the app root. Plans the reminders again on start, on a new day, on return to the
 * app and after relevant writes; it reads the db itself, so logging never re-renders the root.
 * `ready` = the tabs are on screen, so a tapped reminder can open its route.
 */
export function useReminderSync(ready: boolean) {
  const today = useToday();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        sync();
      }, DEBOUNCE_MS);
    };
    soon();
    const data = onReminderDataChange(soon);
    const offChanged = onNotificationsChanged(soon);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') soon();
      // timers stop in the background: a log made just before leaving must still drop its reminder
      else if (timer) {
        clearTimeout(timer);
        timer = undefined;
        sync();
      }
    });
    return () => {
      clearTimeout(timer);
      data.remove();
      offChanged();
      app.remove();
    };
  }, [today]);

  // also holds the tap that started a killed app
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !response) return;
    const { data } = response.notification.request.content;
    if (data?.kind !== 'reminder') return;
    // handled once: it must not open again on the next mount
    Notifications.clearLastNotificationResponse();
    if (isReminderRoute(data.route)) router.navigate(data.route as Href);
  }, [ready, response]);
}
