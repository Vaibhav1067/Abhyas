import { act, renderHook } from '@testing-library/react-native';

import { useToday } from './useToday';

it('moves to the next day when midnight passes with the screen open', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 22, 23, 59, 50) });
  const { result } = await renderHook(() => useToday());
  expect(result.current).toBe('2026-12-22');
  await act(async () => jest.advanceTimersByTime(30_000));
  expect(result.current).toBe('2026-12-23');
  jest.useRealTimers();
});
