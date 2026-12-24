import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const { AndroidHaptics, ImpactFeedbackStyle, NotificationFeedbackType } = Haptics;

/**
 * Android's own effects are short and crisp, and follow the phone's touch-feedback setting; Expo's
 * selection and impact are 50 ms buzzes there. A phone too old for an effect gets the buzz.
 */
async function feel(android: Haptics.AndroidHaptics, other: () => Promise<void>) {
  if (Platform.OS !== 'android') return other();
  try {
    await Haptics.performAndroidHapticsAsync(android);
  } catch {
    await other();
  }
}

const selection = () => void feel(AndroidHaptics.Clock_Tick, Haptics.selectionAsync);
const tap = () =>
  void feel(AndroidHaptics.Virtual_Key, () => Haptics.impactAsync(ImpactFeedbackStyle.Light));
const thud = () =>
  void feel(AndroidHaptics.Long_Press, () => Haptics.impactAsync(ImpactFeedbackStyle.Heavy));
const success = () => void Haptics.notificationAsync(NotificationFeedbackType.Success);

/** Each beat plays at its own ms; the returned function drops those still to come. */
function rhythm(beats: readonly (readonly [atMs: number, play: () => void])[]) {
  const timers = beats.map(([at, play]) => setTimeout(play, at));
  return () => timers.forEach(clearTimeout);
}

/** When a hold ticks, as a share of its length: closer and closer, like something winding up. */
const CHARGE = [0, 0.26, 0.46, 0.61, 0.73, 0.82, 0.89, 0.95];

/** The whole haptic vocabulary (DESIGN.md "Motion & haptics"). Nothing fires on scroll. */
export const haptics = {
  /** stepper and dial detents, tab changes */
  selection,
  /** tile presses */
  tap,
  /** something heavy lands: a set logged, a hold completed */
  thud,
  /** a pour: food or water logged */
  pour: () => void Haptics.impactAsync(ImpactFeedbackStyle.Medium),
  /** stickers, goals met */
  success,
  /** a new best: two knocks, then the cheer */
  record: () =>
    void rhythm([
      [0, thud],
      [130, thud],
      [300, success],
    ]),
  /** rest is over: ready, steady, go */
  go: () =>
    void rhythm([
      [0, tap],
      [160, tap],
      [320, thud],
    ]),
  /** winds up over a press and hold; call what it returns if the hold is let go */
  charge: (ms: number) =>
    rhythm(CHARGE.map((share) => [share * ms, share < 0.7 ? selection : tap] as const)),
};
