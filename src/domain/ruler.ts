/**
 * A ruler's numbers. A place on it is counted in steps (24.5 = halfway between two marks); a value
 * always sits on a mark, a multiple of the step, whatever it was before.
 */

/** A long mark every 10 where the step allows it (2.5 kg → every 4th), else every 5th. */
export function longMarkEvery(step: number): number {
  const n = 10 / step;
  return Number.isInteger(n) && n > 2 && n < 9 ? n : 5;
}

/** First and last mark inside the limits. */
export const marks = (step: number, min: number, max: number) => ({
  lo: Math.ceil(min / step),
  hi: Math.floor(max / step),
});

export function valueAt(mark: number, step: number): number {
  'worklet';
  // + 0 turns -0 into 0
  return Math.round(mark * step * 1000) / 1000 + 0;
}

/** Past either end the ruler still gives a little. */
export function withStretch(place: number, lo: number, hi: number): number {
  'worklet';
  if (place < lo) return lo - (lo - place) * 0.25;
  if (place > hi) return hi + (place - hi) * 0.25;
  return place;
}

/** How long a flick carries on, seconds of its speed. */
const CARRY = 0.16;

/** The mark it comes to rest on when let go at `place`, moving at `speed` marks a second. */
export function landing(place: number, speed: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, Math.round(place + speed * CARRY))) + 0;
}
