import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { motion } from '@/theme/tokens';

import { Spoken } from './spoken';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** impactLight on press-in (tiles); off for controls with their own haptic */
  haptic?: boolean;
};

/** Press = spring to 0.97 and back. No ripple. */
export function PressableScale({ style, onPressIn, onPressOut, haptic, ...rest }: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Spoken value={!!rest.accessibilityLabel}>
      <AnimatedPressable
        accessibilityRole="button"
        onPressIn={(e) => {
          if (!reduceMotion) scale.set(withSpring(motion.pressScale, motion.spring));
          if (haptic && !rest.disabled) haptics.tap();
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.set(reduceMotion ? 1 : withSpring(1, motion.spring));
          onPressOut?.(e);
        }}
        style={[style, animated]}
        {...rest}
      />
    </Spoken>
  );
}
