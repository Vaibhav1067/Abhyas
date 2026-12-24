import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Wall-clock ms, refreshed every `everyMs` while `on`, and at once on return to the app: timers read
 * real time, never count down.
 */
export function useNow(everyMs = 1000, on = true): number {
  const [now, setNow] = useState(Date.now);
  // switched on: the last tick may be minutes old, and a rest bar would flash "4:37" for a frame
  const [wasOn, setWasOn] = useState(on);
  if (wasOn !== on) {
    setWasOn(on);
    if (on) setNow(Date.now);
  }
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, everyMs);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [everyMs, on]);
  return now;
}

/** Whole seconds on a set stopwatch. A forgotten one stops at a day, the most a set can hold. */
export const elapsedSec = (startedAt: number) =>
  Math.min(86400, Math.max(0, Math.round((Date.now() - startedAt) / 1000)));

/** "4:05" / "1:02:09". */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** 62.5 → "62.5", 60 → "60". */
export const kg = (n: number | null | undefined) =>
  n == null ? '–' : String(Math.round(n * 100) / 100);
