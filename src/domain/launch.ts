/** How the logo comes in when the app starts: seconds in, numbers out, so it can be tested. */

export type LaunchFrame = {
  /** the a: 0 = standing, −1 = still above the screen; and its squash */
  fall: number;
  sx: number;
  sy: number;
  /** the bar: 0 = down, −1 = still above the screen */
  barFall: number;
  /** and once it is down: 1 = lying on the a, 0 = raised to its place, less = higher */
  lies: number;
  /** size of the whole mark */
  zoom: number;
  /** 0–1: the hole opens onto the app */
  iris: number;
  /** 0–1: the way through the hole */
  through: number;
};

/** the a lands, the bar lands on it, everything draws a breath, then it flies through */
export const LANDS = 0.32;
export const BAR_LANDS = 0.66;
const BAR_FALLS = 0.18;
const BREATH = 1.04;
const FLIES = 1.2;
export const LAUNCH_ENDS = 1.72;

const clamp = (x: number) => {
  'worklet';
  return x < 0 ? 0 : x > 1 ? 1 : x;
};
const smooth = (x: number) => {
  'worklet';
  const p = clamp(x);
  return p * p * (3 - 2 * p);
};
/** a knock that rings out: 1 at the hit, 0 before it */
const knock = (t: number, damp: number, speed: number) => {
  'worklet';
  return t < 0 ? 0 : Math.exp(-damp * t) * Math.cos(speed * t);
};

/** thrown back up off the a, over its place, and down into it */
const raise = (t: number) => {
  'worklet';
  return t < 0 ? 1 : Math.exp(-7 * t) * (Math.cos(15 * t) - 1.7 * Math.sin(15 * t));
};

/** `reach`: how many times bigger the mark gets until its hole is larger than the screen. */
export function launchFrame(t: number, reach: number): LaunchFrame {
  'worklet';
  const drop = clamp(t / LANDS);
  const press = 0.24 * knock(t - LANDS, 9, 23) + 0.13 * knock(t - BAR_LANDS, 10, 26);
  const stretch = t < LANDS ? 0.16 * drop : 0;
  const barDrop = clamp((t - BAR_LANDS + BAR_FALLS) / BAR_FALLS);
  const through = clamp((t - FLIES) / (LAUNCH_ENDS - FLIES));
  const breath = smooth((t - BREATH) / (FLIES - BREATH));
  return {
    fall: drop * drop - 1,
    sy: 1 + stretch - press,
    sx: 1 - stretch * 0.6 + press * 0.75,
    barFall: barDrop * barDrop - 1,
    lies: raise(t - BAR_LANDS),
    // even steps of "times bigger" feel like an even speed
    zoom: (1 - 0.12 * breath) * Math.pow(reach / 0.88, Math.pow(through, 1.5)),
    iris: smooth((t - BREATH) / (FLIES - BREATH + 0.06)),
    through,
  };
}
