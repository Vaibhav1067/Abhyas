import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';

import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from './TabBar';

/** px scrolled until the strip behind the clock is solid */
const STRIP_BY = 24;

type Props = {
  children: ReactNode;
  overlay?: ReactNode;
  /** the first thing on the screen reaches up behind the clock: the strip waits for a scroll */
  bleeds?: boolean;
};

/**
 * A scrolling screen with bento side padding. The status-bar strip stays solid `bg` so content
 * never runs under the clock (edge-to-edge Android); the bottom clears the floating tab bar.
 */
export function Screen({ children, overlay, bleeds = false }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const scrolled = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrolled.set(e.contentOffset.y);
  });
  const strip = useAnimatedStyle(() => ({
    opacity: bleeds ? Math.min(1, Math.max(0, scrolled.get() / STRIP_BY)) : 1,
  }));
  return (
    <View style={[styles.fill, { backgroundColor: c.bg }]}>
      <Animated.ScrollView
        onScroll={bleeds ? onScroll : undefined}
        showsVerticalScrollIndicator={false}
        // a tap on a suggestion or button acts at once instead of only closing the keyboard
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + space.xs,
          paddingHorizontal: bento.side,
          paddingBottom: insets.bottom + TAB_BAR_GAP + TAB_BAR_HEIGHT + space.lg,
          gap: bento.gap,
        }}
      >
        {children}
      </Animated.ScrollView>
      <Animated.View
        pointerEvents="none"
        style={[styles.status, { height: insets.top, backgroundColor: c.bg }, strip]}
      />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  status: { position: 'absolute', top: 0, left: 0, right: 0 },
});
