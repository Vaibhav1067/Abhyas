import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useNow } from './useNow';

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
