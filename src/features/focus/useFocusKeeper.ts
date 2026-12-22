import { useEffect } from 'react';
import { AppState } from 'react-native';

import { focusView } from '@/domain/focus';
import { useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';

import { settleTimer } from './timer';

function settle() {
  try {
    settleTimer();
  } catch (e) {
    // the state is still stored, so the next open (or the next tap) saves it
    console.warn('[focus] settle failed', e);
  }
}

/**
 * Mounted once at the app root: saves a focus phase the moment it runs out, or as soon as the app
 * is back if it ran out in the background or while the app was dead.
 */
export function useFocusKeeper() {
  const timer = useSettings().settings.focusTimer;
  useEffect(() => {
    if (!timer) return;
    settle();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && settle());
    const { status, endsAt } = focusView(timer, Date.now());
    const end =
      status === 'running' && endsAt != null
        ? setTimeout(() => {
            settle();
            // the notification is muted while the app is open; a late timer (app was away) stays quiet
            if (Date.now() - endsAt < 2000) haptics.success();
          }, endsAt - Date.now())
        : undefined;
    return () => {
      sub.remove();
      clearTimeout(end);
    };
  }, [timer]);
}
