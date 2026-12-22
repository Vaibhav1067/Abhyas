import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey, type DayKey } from './dates';

/**
 * Today's day key, following the clock past midnight and on return to the app. Components must use
 * this, not `dayKey()`: the React Compiler memoises that call, so the day would freeze at mount.
 */
export function useToday(): DayKey {
  const [today, setToday] = useState(() => dayKey());
  useEffect(() => {
    const check = () => setToday(dayKey());
    const timer = setInterval(check, 30_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return today;
}
