import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useNow } from './useNow';

it('is current from the first render after it is switched on', async () => {
  jest.useFakeTimers({ now: 1000 });
  const seen: number[] = [];
  const { rerender } = await renderHook(
    ({ on }: { on: boolean }) => {
      const now = useNow(250, on);
      if (on) seen.push(now);
      return now;
    },
    { initialProps: { on: false } },
  );
  jest.setSystemTime(300_000);
  await rerender({ on: true });
  expect(seen[seen.length - 1]).toBe(300_000);
  jest.useRealTimers();
});

it('catches up at once when the app comes back, without waiting for the next tick', async () => {
  let change: (s: string) => void = () => {};
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: typeof change) => {
    change = cb;
    return { remove: () => {} };
  }) as unknown as typeof AppState.addEventListener);
  jest.useFakeTimers({ now: 1000 });
  const { result } = await renderHook(() => useNow(30_000));
  jest.setSystemTime(9_000_000);
  await act(async () => change('background'));
  expect(result.current).toBe(1000);
  await act(async () => change('active'));
  expect(result.current).toBe(9_000_000);
  jest.useRealTimers();
});
