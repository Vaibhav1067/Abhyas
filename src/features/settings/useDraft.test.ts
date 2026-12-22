import { act, renderHook } from '@testing-library/react-native';

import { useDraft } from './useDraft';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));

it('leaving the screen saves what was typed', async () => {
  const save = jest.fn();
  const { result, unmount } = await renderHook(() => useDraft(save));
  await act(async () => result.current.change('Chennai'));
  expect(result.current.draft).toBe('Chennai');
  expect(save).not.toHaveBeenCalled();
  await unmount();
  expect(save.mock.calls).toEqual([['Chennai']]);
});

it('saves once: not again on leaving, and not at all when nothing was typed', async () => {
  const save = jest.fn();
  const { result, unmount } = await renderHook(() => useDraft(save));
  await act(async () => result.current.commit());
  expect(save).not.toHaveBeenCalled();
  await act(async () => result.current.change('Pune'));
  await act(async () => result.current.commit());
  expect(result.current.draft).toBeNull();
  await unmount();
  expect(save).toHaveBeenCalledTimes(1);
});
