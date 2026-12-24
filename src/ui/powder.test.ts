import type { Surface } from './liquid';
import {
  calmAt,
  fallTime,
  flow,
  type Grains,
  grainsAt,
  heapAt,
  pourFor,
  pourMore,
  scoopPose,
  type Serving,
  settledAt,
} from './powder';

const start = (rise = 0.2) => pourMore(null, 0, rise).serving;
const FALL = 0.3;
const times = (s: Serving) =>
  Array.from({ length: Math.ceil(settledAt(s) * 60) + 1 }, (_, i) => i / 60);
const surface: Surface = { time: 0, base: 300, lean: 0, W: 236, stir: 0, x0: 148 };
const grains = (s: Serving, t: number, deep = 320, base = 300) =>
  grainsAt(s, t, { x: 156, y: 80 }, { ...surface, base }, 1, deep, { x: 148, high: 0, wide: 24 });
const falling = ({ core, light, mid, dark }: Grains) =>
  core.length / 2 + light.length + mid.length + dark.length;

describe('one serving', () => {
  it('comes in level, tips, and leaves the way it came', () => {
    const s = start();
    expect(scoopPose(s, 0)).toMatchObject({ slide: 0, tip: 0, full: 1 });
    expect(scoopPose(s, 0.2).tip).toBe(0);
    expect(scoopPose(s, s.end)).toMatchObject({ slide: 1, tip: 1, full: 0 });
    expect(scoopPose(s, settledAt(s))).toMatchObject({ slide: 0, tip: 0 });
  });

  it('is out of sight again after about 1.7 s', () => {
    const s = start();
    expect(scoopPose(s, 1.8).slide).toBe(0);
    expect(scoopPose(s, 1.5).slide).toBeGreaterThan(0);
  });

  it('shakes twice after the last of it', () => {
    const s = start();
    const shaken = times(s).filter((t) => scoopPose(s, t).shake > 0.5);
    expect(shaken.every((t) => t > s.end)).toBe(true);
    const bursts = shaken.filter((t, i) => i === 0 || t - shaken[i - 1] > 0.05);
    expect(bursts).toHaveLength(2);
  });

  it('pours more for a bigger rise', () => {
    expect(pourFor(0.6)).toBeGreaterThan(pourFor(0.1));
    expect(pourFor(5)).toBe(pourFor(1));
  });

  it('leaves nothing behind when the clock stops', () => {
    const s = start(1);
    const t = settledAt(s);
    const left = grains(s, t);
    expect(falling(left) + left.under.flat().length).toBe(0);
    expect(heapAt(s, t, FALL)).toBe(0);
    expect(calmAt(s, t)).toBe(0);
  });

  it.each([
    ['tall', 320],
    ['short', 138],
  ])('keeps at most 250 grains in the air (%s tile)', (_name, deep) => {
    const s = start(1);
    const most = Math.max(...times(s).map((t) => falling(grains(s, t, deep, 80 + deep))));
    expect(most).toBeGreaterThan(80);
    expect(most).toBeLessThanOrEqual(250);
  });

  it('falls faster and faster', () => {
    expect(fallTime(200)).toBeLessThan(2 * fallTime(100));
    expect(fallTime(-5)).toBe(0);
  });
});

describe('another one while it pours', () => {
  /** nothing on screen may jump at the moment it is added */
  function expectNoJump(s: Serving, t: number) {
    const { serving, at } = pourMore(s, t, 0.2);
    const [was, is] = [scoopPose(s, t), scoopPose(serving, at)];
    expect(is.slide).toBeCloseTo(was.slide, 5);
    expect(is.tip).toBeCloseTo(was.tip, 5);
    expect(heapAt(serving, at, FALL)).toBeCloseTo(heapAt(s, t, FALL), 0);
    expect(Math.abs(calmAt(serving, at) - calmAt(s, t))).toBeLessThan(0.1);
    return { serving, at };
  }

  it('tops up the flow', () => {
    const s = start();
    const t = s.begin + 0.2;
    const { serving, at } = expectNoJump(s, t);
    expect(at).toBe(t);
    expect(serving.end).toBeGreaterThan(s.end);
    expect(grains(serving, at)).toEqual(grains(s, t));
  });

  it('does not grow without end under quick taps', () => {
    let s = start(1);
    for (let i = 0; i < 20; i++) s = pourMore(s, 0.6, 1).serving;
    expect(s.end).toBeLessThan(2);
  });

  it('starts flowing again from a scoop that is being shaken', () => {
    const s = start();
    const t = s.end + 0.1;
    const { serving, at } = expectNoJump(s, t);
    expect(at).toBe(t);
    expect(falling(grains(serving, at))).toBe(falling(grains(s, t)));
    expect(flow(serving, t + 0.2)).toBe(1);
  });

  it('turns a leaving scoop round where it is', () => {
    const s = start();
    const { serving, at } = expectNoJump(s, s.end + 0.55);
    expect(at).toBeLessThan(s.end);
    expect(scoopPose(serving, at + 0.4).slide).toBe(1);
  });

  it('starts over once everything has settled', () => {
    const s = start();
    expect(pourMore(s, settledAt(s), 0.2)).toEqual(pourMore(null, 0, 0.2));
  });
});
