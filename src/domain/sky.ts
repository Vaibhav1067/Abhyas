/** Where the sun and the moon stand over the Today header. Hours are local, 0–24. */

/** Rise and set when no forecast says better: about right for India all year. */
export const SUN_HOURS = { rise: 6.25, set: 18.5 };
export type SunHours = typeof SUN_HOURS;

export type Sky = {
  /** 0–1 from one side of its arc to the other; below the horizon outside that */
  sun: number;
  moon: number;
  /** 0 night – 1 day, soft around sunrise and sunset */
  day: number;
  /** 0–1: how close to the horizon the sun is, just before and after it crosses */
  low: number;
};

const smooth = (from: number, to: number, x: number) => {
  'worklet';
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function skyAt(hour: number, { rise, set }: SunHours): Sky {
  'worklet';
  const h = ((hour % 24) + 24) % 24;
  const night = rise + 24 - set;
  const sun = (h - rise) / (set - rise);
  // hours since the last sunset, so midnight does not break its arc
  const dark = (((h - set) % 24) + 24) % 24;
  // up or down by about an hour, as a share of the day
  const up = Math.min(h - rise, set - h);
  return {
    sun,
    moon: dark <= night ? dark / night : dark - 24 > -2 ? (dark - 24) / night : 2,
    day: smooth(-0.9, 0.6, up),
    low: smooth(-1.4, -0.2, up) * (1 - smooth(0.7, 2.6, up)),
  };
}

/** Height over the horizon (0–1, negative below it) at `along` an arc. */
export function arc(along: number): number {
  'worklet';
  return Math.sin(Math.PI * Math.min(1.5, Math.max(-0.5, along)));
}

const SYNODIC_DAYS = 29.530588853;
/** a new moon: 2000-01-06 18:14 UTC */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** How far through its month the moon is: 0 new, 0.25 half and growing, 0.5 full. */
export function moonPhase(at: number): number {
  const months = (at - NEW_MOON) / 86_400_000 / SYNODIC_DAYS;
  return months - Math.floor(months);
}

export const SKY_KINDS = ['clear', 'cloudy', 'rain', 'snow'] as const;
export type SkyKind = (typeof SKY_KINDS)[number];

/** What falls or hangs in the sky for a WMO weather code (Open-Meteo's `weather_code`). */
export function skyKind(code: number): SkyKind {
  if (code <= 1) return 'clear';
  if (code <= 48) return 'cloudy';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}
