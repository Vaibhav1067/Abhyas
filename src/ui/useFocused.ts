import { useIsFocused } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

/** True while this screen is the one in front (tabs stay mounted behind it). Faked in jest.setup.js. */
export const useFocused = () => useIsFocused();

/**
 * True while idle loops (lava, blink, breathe) may run: never under reduce motion, nor on a screen
 * left behind. In the background the OS already stops Reanimated's frames and the accelerometer.
 */
export function useIdleMotion(): boolean {
  const reduceMotion = useReducedMotion();
  return useFocused() && !reduceMotion;
}
