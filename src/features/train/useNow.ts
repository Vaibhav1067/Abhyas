import { useEffect, useState } from 'react';

/** Wall-clock ms, refreshed every `everyMs` while `on`: timers read real time, never count down. */
export function useNow(everyMs = 1000, on = true): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs, on]);
  return now;
}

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
