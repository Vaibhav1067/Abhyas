/**
 * The motion of a scoop pouring powder into a tile, as closed formulas of time: no state per grain,
 * and nothing to undo when it is interrupted. `drawPowder.ts` paints it, `LavaFill` runs the clock.
 */
import { type Surface, surfaceY } from './liquid';

/** What is being poured, in seconds on its own clock (0: the scoop is just out of sight). */
export type Serving = {
  /** the flow at its fullest starts and stops here */
  begin: number;
  end: number;
  /** a serving that was already running out when this one was added: its last grains still fall */
  last: { begin: number; end: number } | null;
  /** 0–1: the heap an earlier serving left on the surface at 0 */
  heap: number;
  /** 0–1: how far the blobs were held down at 0 */
  calm: number;
};

/** the scoop comes in and tips over in this time, and leaves the same way */
const ARRIVE = 0.54;
const LEAVE = 0.36;
/** the first grains go over the lip before it is all the way over */
const BEGIN = 0.4;
/** a grain's way down is never longer than this, so nothing is left in the air at the end */
const LONGEST_FALL = 0.62;
const FADE_IN = 0.1;
const FADE_OUT = 0.14;
/** the two shakes, in seconds after `end`: [start, length] */
const SHAKES = [
  [0.05, 0.14],
  [0.21, 0.13],
] as const;
const SHAKEN = 0.38;
const SINK = 0.5;
/** however often it is topped up, it stops this soon after the last tap */
const MOST_AHEAD = 1.3;

/** px/s² */
const GRAVITY = 1500;
/** most grains in the air at once */
const IN_AIR = 240;
/** seconds a grain is seen going under, and which ones are (one in …) */
const MELT = 0.66;
const SEEN_UNDER = 7;
const GRAINS = 512;
/** Spread of each grain: sideways (−1–1, most near the middle), and two even ones (0–1). */
const SCATTER = Array.from({ length: GRAINS }, (_, i) => {
  const even = (seed: number) => {
    const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return [even(1) + even(2) - 1, even(3), even(4)];
});

const clamp = (x: number) => {
  'worklet';
  return Math.min(1, Math.max(0, x));
};
const smooth = (x: number) => {
  'worklet';
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};

/** Seconds of full flow for a rise of the level (0–1): more protein, more powder. */
export function pourFor(rise: number): number {
  'worklet';
  return 0.42 + 0.55 * clamp(rise);
}

/** When everything has settled and the clock can stop. */
export function settledAt({ end }: Pick<Serving, 'end'>): number {
  'worklet';
  return end + SHAKEN + LONGEST_FALL + MELT;
}

/** 0–1 on its way in: 0 out of sight, 1 tipped over the tile. */
function arrived(t: number, end: number): number {
  'worklet';
  return Math.min(clamp(t / ARRIVE), clamp(1 - (t - end - SHAKEN) / LEAVE));
}

/** How the scoop is held at `t`: `slide` 1 = in place, `tip` 1 = poured out, `full` 0–1. */
export function scoopPose({ begin, end }: Serving, t: number) {
  'worklet';
  const u = arrived(t, end);
  let shake = 0;
  for (const [from, long] of SHAKES) {
    const k = (t - end - from) / long;
    if (k > 0 && k < 1) shake = Math.sin(k * 2 * Math.PI) * (1 - 0.35 * k);
  }
  const s = clamp(u / 0.62);
  return {
    // out slows into place; the same curve backwards takes it away
    slide: 1 - (1 - s) * (1 - s) * (1 - s),
    tip: smooth((u - 0.4) / 0.6),
    shake,
    full: t < begin ? 1 : clamp((end - t) / Math.max(0.4, end - begin)),
  };
}

/** 0–1: how far the lava's blobs keep under, out of the way; they come back slowly. */
export function calmAt(serving: Serving, t: number): number {
  'worklet';
  const { begin, end, calm } = serving;
  if (t < begin) return Math.max(calm, scoopPose(serving, t).slide);
  return 1 - smooth((t - end - SHAKEN) / 1);
}

function windowFlow(r: number, begin: number, end: number, shaken: boolean): number {
  'worklet';
  if (r <= begin) return 0;
  if (r < end) return clamp((r - begin) / FADE_IN) * clamp((end - r) / FADE_OUT);
  if (shaken) {
    for (const [from, long] of SHAKES) {
      const k = (r - end - from) / long;
      if (k > 0 && k < 1) return 0.45 * Math.sin(Math.PI * k);
    }
  }
  return 0;
}

/** 0–1: how much goes over the lip at `r`. */
export function flow({ begin, end, last }: Serving, r: number): number {
  'worklet';
  const now = windowFlow(r, begin, end, true);
  return last ? Math.max(now, windowFlow(r, last.begin, last.end, r < begin)) : now;
}

/** Seconds a grain needs for `drop` px. */
export function fallTime(drop: number, speed = 40): number {
  'worklet';
  const t = (Math.sqrt(speed * speed + 2 * GRAVITY * Math.max(0, drop)) - speed) / GRAVITY;
  return Math.min(LONGEST_FALL, t);
}

/** 0–1: the heap on the surface at `t`, for grains that fall for `fall` seconds. */
export function heapAt({ begin, end, last, heap }: Serving, t: number, fall: number): number {
  'worklet';
  const pile = (from: number, to: number) =>
    Math.sqrt(clamp((t - from - fall) / 0.4)) * (1 - smooth((t - to - fall + 0.08) / SINK));
  return Math.max(
    pile(begin, end),
    last ? pile(last.begin, last.end) : 0,
    heap * (1 - smooth(t / SINK)),
  );
}

/**
 * Another `rise` logged at `t` of a serving (null: nothing is running). Returns the serving that
 * goes on, and where its clock stands: a scoop that was leaving turns round where it is.
 */
export function pourMore(
  serving: Serving | null,
  t: number,
  rise: number,
): { serving: Serving; at: number } {
  'worklet';
  const more = pourFor(rise);
  if (!serving || t >= settledAt(serving)) {
    return { serving: { begin: BEGIN, end: BEGIN + more, last: null, heap: 0, calm: 0 }, at: 0 };
  }
  // still flowing: it just flows for longer, and the grains in the air don't notice
  if (t < serving.end - FADE_OUT) {
    const end = Math.max(serving.end, Math.min(serving.end + more, t + MOST_AHEAD));
    return { serving: { ...serving, end }, at: t };
  }
  if (t < serving.end + SHAKEN) {
    const { begin, end } = serving;
    const last = { begin, end };
    return { serving: { ...serving, begin: t, end: t + more, last }, at: t };
  }
  const at = arrived(t, serving.end) * ARRIVE;
  const begin = Math.max(BEGIN, at);
  return {
    serving: {
      begin,
      end: begin + more,
      last: null,
      heap: heapAt(serving, t, 0.2),
      calm: calmAt(serving, t),
    },
    at,
  };
}

/** Seconds from the start until the heap is high enough to start going under: the level rises. */
export function riseDelay({ begin }: Serving, t: number, fall: number): number {
  'worklet';
  return Math.max(0, begin + fall + 0.22 - t);
}

export type Spot = { x: number; y: number };
/** Grains by how they are drawn. */
export type Grains = {
  /** pairs of points: streaks that close the stream up as it gets faster */
  core: Spot[];
  light: Spot[];
  mid: Spot[];
  dark: Spot[];
  under: Spot[][];
};

/**
 * Every grain to draw at `t`. They leave the lip at `from`, `k` px to a design px, and never fall
 * further than `deep` px; `pile` is the heap they land on; below the surface some go on sinking, spread out and are gone (`under`,
 * by age).
 */
export function grainsAt(
  serving: Serving,
  t: number,
  from: Spot,
  s: Surface,
  k: number,
  deep: number,
  pile: { x: number; high: number; wide: number },
): Grains {
  'worklet';
  const out: Grains = { core: [], light: [], mid: [], dark: [], under: [[], [], []] };
  // a short fall leaves room for a denser stream; fixed per tile, or grains would jump
  const rate = Math.round(IN_AIR / fallTime(deep));
  const newest = Math.floor(t * rate);
  for (let n = newest; n > newest - (LONGEST_FALL + MELT) * rate && n > 0; n--) {
    const [side, a, b] = SCATTER[n % GRAINS];
    const released = n / rate;
    // a thinner flow leaves grains out
    if (flow(serving, released) <= a) continue;
    const age = t - released;
    const speed = 24 + 44 * b;
    const x = from.x + side * (5.5 + 36 * age) * k - (16 + 12 * a) * age * k;
    const y = from.y + (b - 0.5) * 4 * k + speed * age + (GRAVITY / 2) * age * age;
    const slope = Math.max(0, 1 - Math.abs(x - pile.x) / pile.wide);
    if (age < LONGEST_FALL && y < surfaceY(x, s) - pile.high * slope + 2) {
      const kind = n % 8;
      if (kind < 2) {
        const cx = from.x + (x - from.x) * 0.36;
        const long = (speed + GRAVITY * age) * 0.015;
        out.core.push({ x: cx, y: Math.max(from.y, y - long) }, { x: cx, y });
      }
      if (kind >= 2 && kind < 5) out.light.push({ x, y });
      if (kind === 5) out.mid.push({ x, y });
      if (kind > 5) out.dark.push({ x, y });
      continue;
    }
    if (n % SEEN_UNDER !== 0) continue;
    const wet = age - fallTime(s.base - from.y, speed);
    if (wet <= 0 || wet >= MELT) continue;
    const m = wet / MELT;
    const turn = b * 2 * Math.PI + s.time * 2.2;
    out.under[Math.floor(m * 3)].push({
      x: x + (side * 34 * m + Math.sin(turn) * 7 * m) * k,
      y: surfaceY(x, s) + (6 + (18 + 30 * a) * m + Math.cos(turn) * 4 * m) * k,
    });
  }
  return out;
}
