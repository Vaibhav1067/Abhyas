import { renderHook } from '@testing-library/react-native';

import { useFocused } from './useFocused';
import { useGoalSticker } from './useGoalSticker';

const focus = (on: boolean) => jest.mocked(useFocused).mockReturnValue(on);
beforeEach(() => focus(true));

/** `settled` outlives a test, so each one uses its own days. */
const open = async (day: string, value: number, ready = true) => {
  const hook = await renderHook(
    (p: { day: string; value: number; goal: number; ready: boolean }) =>
      useGoalSticker(p.day, p.value, p.goal, p.ready),
    { initialProps: { day, value, goal: 120, ready } },
  );
  return {
    now: () => hook.result.current,
    to: (value: number, more: { day?: string; goal?: number } = {}) =>
      hook.rerender({ day, value, goal: 120, ready: true, ...more }),
  };
};

it('slaps when the goal is crossed, stays put after, and only once that day', async () => {
  const s = await open('d1', 90);
  expect(s.now()).toBeNull();
  await s.to(125);
  expect(s.now()).toBe('slap');
  await s.to(140);
  expect(s.now()).toBe('slap');
  await s.to(90); // undone
  expect(s.now()).toBeNull();
  await s.to(125);
  expect(s.now()).toBe('stuck');
  expect((await open('d1', 125)).now()).toBe('stuck'); // another screen, or a remount
});

it('a day already met on open never slaps, even while the value is still loading', async () => {
  const s = await open('d2', 0, false);
  await s.to(130);
  expect(s.now()).toBe('stuck');
  await s.to(100);
  await s.to(130);
  expect(s.now()).toBe('stuck');
});

it('waits until the screen is back in front', async () => {
  const s = await open('d3', 90);
  focus(false);
  await s.to(125);
  expect(s.now()).toBeNull();
  focus(true);
  await s.to(125);
  expect(s.now()).toBe('slap');
});

it('a lowered goal, no goal, or a new day is not a crossing', async () => {
  const s = await open('d4', 100);
  await s.to(100, { goal: 90 });
  expect(s.now()).toBe('stuck');
  await s.to(0, { day: 'd5' });
  expect(s.now()).toBeNull();
  await s.to(50, { day: 'd5', goal: 0 });
  expect(s.now()).toBeNull();
  await s.to(120, { day: 'd5' });
  expect(s.now()).toBe('slap');
});
