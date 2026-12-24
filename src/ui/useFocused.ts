import { useIsFocused } from 'expo-router';
import { createContext, useContext } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

/** True while this screen is the one in front (tabs stay mounted behind it). Faked in jest.setup.js. */
export const useFocused = () => useIsFocused();

/** False while the logo still covers the app (`LaunchIntro`): the frames are all its own then. */
export const StageContext = createContext(true);

/**
 * True while idle loops (lava, blink, breathe) may run: never under reduce motion, nor on a screen
 * left behind or still covered. In the background the OS already stops Reanimated's frames and the
 * accelerometer.
 */
export function useIdleMotion(): boolean {
  const reduceMotion = useReducedMotion();
  const open = useContext(StageContext);
  return useFocused() && open && !reduceMotion;
}
