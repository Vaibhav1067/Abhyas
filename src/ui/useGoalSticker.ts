// src/ui/useGoalSticker.ts: useGoalSticker(day: DayKey, value: number, goal: number, ready: boolean): 'slap' | 'stuck' | null
import { useEffect, useRef, useState } from 'react';

import type { DayKey } from '@/utils/dates';

import { useFocused } from './useFocused';

/**
 * Days whose goal was already met when seen, or already celebrated on some screen.
 * shortcut: in memory, so undoing below the goal, killing the app and re-adding slaps once more;
 * persist it if that ever matters.
 */
const settled = new Set<DayKey>();

/**
 * The goal-met moment, at most once per day across screens: 'slap' when `value` crosses `goal`
 * while (or before returning to) this screen, 'stuck' when it was already met, null while it isn't.
 * Render `{sticker && <Sticker slap={sticker === 'slap'} />}`; the Sticker brings the haptic.
 * `ready`: `value` and `goal` are loaded and really belong to `day` (a live query still holds the
 * previous day's rows for a moment after `day` changes).
 */
export function useGoalSticker(
  day: DayKey,
  value: number,
  goal: number,
  ready: boolean,
): 'slap' | 'stuck' | null {
  const focused = useFocused();
  const last = useRef<{ day: DayKey; value: number } | null>(null);
  const [sticker, setSticker] = useState<{ day: DayKey; how: 'slap' | 'stuck' } | null>(null);
  const met = goal > 0 && value >= goal;

  useEffect(() => {
    // behind another screen nobody would see it: wait until the user is back
    if (!ready || !focused) return;
    const before = last.current?.day === day ? last.current.value : null;
    last.current = { day, value };
    // a goal lowered below what was already eaten is not a crossing
    const crossed = met && before !== null && before < goal && !settled.has(day);
    if (met) settled.add(day);
    setSticker((s) => {
      if (!met) return null;
      return s?.day === day ? s : { day, how: crossed ? 'slap' : 'stuck' };
    });
  }, [day, value, goal, met, ready, focused]);

  return met && sticker?.day === day ? sticker.how : null;
}
