import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { haptics } from './haptics';

jest.mock('expo-haptics', () => ({
  ...jest.requireActual('expo-haptics'),
  performAndroidHapticsAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
}));

const crisp = jest.mocked(Haptics.performAndroidHapticsAsync);
const os = Platform.OS;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Platform.OS = 'android';
});
afterEach(() => {
  jest.useRealTimers();
  Platform.OS = os;
});

it('uses Android’s own tick, and the buzz only where the phone lacks it', async () => {
  haptics.selection();
  await Promise.resolve();
  expect(crisp).toHaveBeenCalledWith(Haptics.AndroidHaptics.Clock_Tick);
  expect(Haptics.selectionAsync).not.toHaveBeenCalled();

  crisp.mockRejectedValueOnce(new Error('unsupported'));
  haptics.selection();
  await jest.advanceTimersByTimeAsync(0);
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it('uses the iOS engine on iOS', () => {
  Platform.OS = 'ios';
  haptics.thud();
  expect(crisp).not.toHaveBeenCalled();
  expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Heavy);
});

it('winds up faster and faster while held', () => {
  const at: number[] = [];
  crisp.mockImplementation(async () => void at.push(Date.now()));
  const start = Date.now();
  haptics.charge(1000);
  jest.advanceTimersByTime(1000);
  const gaps = at.slice(1).map((t, i) => t - at[i]);
  expect(at[0] - start).toBeLessThan(5);
  expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
});

it('goes quiet at once when the hold is let go', () => {
  const stop = haptics.charge(1000);
  jest.advanceTimersByTime(300);
  const played = crisp.mock.calls.length;
  stop();
  jest.advanceTimersByTime(2000);
  expect(crisp).toHaveBeenCalledTimes(played);
});
