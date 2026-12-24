import { arc, moonPhase, skyAt, skyKind, SUN_HOURS } from './sky';

const at = (hour: number) => skyAt(hour, SUN_HOURS);

it('has the sun at the top of its arc at midday and the moon there halfway through the night', () => {
  const noon = (SUN_HOURS.rise + SUN_HOURS.set) / 2;
  expect(at(noon)).toMatchObject({ day: 1, low: 0 });
  expect(at(noon).sun).toBeCloseTo(0.5);
  expect(arc(at(noon).moon)).toBeLessThan(0);
  expect(at(noon + 12)).toMatchObject({ day: 0, low: 0 });
  expect(at(noon + 12).moon).toBeCloseTo(0.5);
  expect(arc(at(noon + 12).sun)).toBeLessThan(0);
});

it('glows while the sun crosses the horizon', () => {
  for (const hour of [SUN_HOURS.rise, SUN_HOURS.set]) {
    expect(at(hour).low).toBe(1);
    expect(at(hour).day).toBeGreaterThan(0);
    expect(at(hour).day).toBeLessThan(1);
  }
});

it('runs on through midnight, and any hour can be asked for', () => {
  expect(at(24.5)).toEqual(at(0.5));
  expect(at(-1)).toEqual(at(23));
  for (let m = 0; m < 24 * 60; m++) {
    const [a, b] = [at(m / 60), at((m + 1) / 60)];
    expect(Math.abs(a.day - b.day)).toBeLessThan(0.03);
    expect(Math.abs(a.low - b.low)).toBeLessThan(0.03);
    // what is over the horizon never jumps
    if (arc(a.sun) > 0 && arc(b.sun) > 0) expect(Math.abs(a.sun - b.sun)).toBeLessThan(0.01);
    if (arc(a.moon) > 0 && arc(b.moon) > 0) expect(Math.abs(a.moon - b.moon)).toBeLessThan(0.01);
  }
});

it('knows tonight’s moon', () => {
  const off = (phase: number, wanted: number) => {
    const d = Math.abs(phase - wanted);
    return Math.min(d, 1 - d);
  };
  // new and full moons as observed; the mean month is up to half a day out
  expect(off(moonPhase(Date.UTC(2024, 0, 11, 11, 57)), 0)).toBeLessThan(0.03);
  expect(off(moonPhase(Date.UTC(2024, 0, 25, 17, 54)), 0.5)).toBeLessThan(0.03);
  expect(off(moonPhase(Date.UTC(1999, 11, 22, 17, 31)), 0.5)).toBeLessThan(0.03);
});

it('reads weather codes', () => {
  expect([0, 1, 2, 3, 45, 51, 65, 73, 80, 86, 95].map(skyKind)).toEqual([
    'clear',
    'clear',
    'cloudy',
    'cloudy',
    'cloudy',
    'rain',
    'rain',
    'snow',
    'rain',
    'snow',
    'rain',
  ]);
});
