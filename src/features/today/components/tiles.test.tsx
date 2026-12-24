import { fireEvent, render, screen } from '@testing-library/react-native';

import { floatPose } from '@/ui/LavaFill';

import type { Board } from '../useTodayBoard';
import { mochiLimits, WATER_SWITCH, WaterTile } from './tiles';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('@/ui/SummitMap', () => ({ SummitMap: () => null }));
jest.mock('./RitualMarbles', () => ({ RitualMarbles: () => null }));
jest.mock('./DotFire', () => ({ DotFire: () => null }));
jest.mock('@/ui/useIdleClock', () => ({ useIdleClock: () => ({ get: () => 0 }) }));
jest.mock('expo-sensors', () => ({ Accelerometer: {} }));
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  return { SvgXml: () => <View testID="mochi" /> };
});
jest.mock('@shopify/react-native-skia', () => {
  const path = {
    moveTo: () => path,
    lineTo: () => path,
    close: () => path,
    addCircle: () => path,
    detach: () => null,
  };
  return {
    Canvas: () => null,
    Picture: () => null,
    createPicture: () => null,
    vec: () => null,
    Skia: { PathBuilder: { Make: () => path } },
  };
});

const SIZE = 48;

it.each([1, 1.3])('Mochi stays in the tile and off the number at font scale %s', (scale) => {
  const h = 2 * 84 * scale + 8;
  const digits = 38 * 1.08 * scale;
  for (let level = 0; level <= 1; level += 0.01) {
    const submerged = level >= WATER_SWITCH;
    const numberTop = submerged ? h - 13 - digits : 13 + 14 * scale + 4;
    // waves and a tilted phone move the surface this far, and lean it this much
    for (const swell of [-24, 0, 24]) {
      for (const slope of [-0.5, 0, 0.5]) {
        const limits = mochiLimits(submerged, scale);
        const { y, rotate } = floatPose(h * (1 - level) + swell, slope, h, {
          size: SIZE,
          ...limits,
        });
        // the drawing's outermost points sit 43 × 49 of 104 units from the middle of its box
        const reach =
          (SIZE / 104) * (43 * Math.sin(Math.abs(rotate)) + 49 * Math.cos(Math.abs(rotate)));
        const [top, bottom] = [y + SIZE / 2 - reach, y + SIZE / 2 + reach];
        expect(top).toBeGreaterThanOrEqual(0);
        expect(bottom).toBeLessThanOrEqual(h);
        if (submerged) expect(bottom).toBeLessThanOrEqual(numberTop);
        else expect(top).toBeGreaterThanOrEqual(numberTop + digits);
      }
    }
  }
});

it('floats freely mid-tile and shows through the water when held under', () => {
  const limits = { size: SIZE, ...mochiLimits(true, 1) };
  expect(floatPose(70, 0, 176, limits).sunk).toBe(0);
  expect(floatPose(0, 0, 176, limits).sunk).toBe(1);
});

it('floats only in a tall tile, only when switched on, and hidden from TalkBack', async () => {
  const fuel = { waterMl: 1500, waterGoalMl: 3000 } as Board['fuel'];
  const mochis = () => screen.queryAllByTestId('mochi', { includeHiddenElements: true });
  const show = async (rows: 1 | 2, mochi: 'hello' | null) => {
    const view = await render(<WaterTile fuel={fuel} rows={rows} mochi={mochi} />);
    const tile = screen.getByLabelText(/1\.5/);
    const liquid = tile.children[0];
    if (typeof liquid === 'string') throw new Error('expected the liquid first');
    await fireEvent(liquid, 'layout', { nativeEvent: { layout: { width: 162, height: 176 } } });
    return view;
  };
  const view = await show(2, 'hello');
  expect(mochis()).toHaveLength(2); // behind the liquid, and the one that shows through it
  expect(screen.queryByTestId('mochi')).toBeNull();
  await view.unmount();
  await (await show(1, 'hello')).unmount();
  expect(mochis()).toHaveLength(0);
  await show(2, null);
  expect(mochis()).toHaveLength(0);
});
