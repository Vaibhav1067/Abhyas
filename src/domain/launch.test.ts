import { BAR_LANDS, LANDS, LAUNCH_ENDS, launchFrame } from './launch';

const at = (t: number) => launchFrame(t, 30);

it('starts with nothing on the screen', () => {
  expect(at(0)).toMatchObject({ fall: -1, barFall: -1, zoom: 1, iris: 0, through: 0 });
});

it('drops the a, squashes it as it lands, then lands the bar on it', () => {
  expect(at(LANDS - 0.02).fall).toBeGreaterThan(-0.2);
  expect(at(LANDS - 0.02).sy).toBeGreaterThan(1);
  expect(at(LANDS)).toMatchObject({ fall: 0 });
  expect(at(LANDS).sy).toBeLessThan(0.8);
  expect(at(LANDS + 0.02).barFall).toBe(-1);
  expect(at(BAR_LANDS)).toMatchObject({ barFall: 0, lies: 1 });
});

it('raises the bar and stands still for a moment', () => {
  expect(at(BAR_LANDS + 0.1).lies).toBeLessThan(-0.5);
  const still = at(1.04);
  expect(Math.abs(still.lies)).toBeLessThan(0.15);
  expect(still.sy).toBeCloseTo(1, 1);
  expect(still.zoom).toBeCloseTo(1);
  expect(still.iris).toBe(0);
});

it('only grows while it flies through, and ends with the hole past the edges', () => {
  let last = 0;
  for (let t = 1.2; t <= LAUNCH_ENDS; t += 0.02) {
    expect(at(t).zoom).toBeGreaterThan(last);
    last = at(t).zoom;
  }
  expect(at(LAUNCH_ENDS)).toMatchObject({ iris: 1, through: 1 });
  expect(at(LAUNCH_ENDS).zoom).toBeCloseTo(30);
});
