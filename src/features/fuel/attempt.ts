import { Alert } from 'react-native';

import { strings } from '@/strings';

/** Runs a write; a failure is said calmly instead of crashing the screen. */
export function attempt<T>(write: () => T): T | undefined {
  try {
    return write();
  } catch (e) {
    console.warn('[fuel] write failed', e);
    Alert.alert(strings.fuel.failed);
    return undefined;
  }
}

/** `attempt` for writes that return nothing: true when it went through. */
export const done = (write: () => void): boolean =>
  attempt(() => {
    write();
    return true;
  }) === true;
