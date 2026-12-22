import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from './TabBar';
import { Text } from './Text';

export type UndoState = { message: string; undo: () => void; key: number } | null;

const SHOW_MS = 5000;

let seq = 0;
/** A new bar; each gets its own key so a second action replays the bar and restarts its timer. */
export const undoState = (message: string, undo: () => void): UndoState => ({
  message,
  undo,
  key: ++seq,
});

/**
 * A dark bar above the tab bar after a delete or an add: a short message and Undo. Gone after 5 s
 * or when `onDone` clears it. A new `key` restarts the timer.
 */
export function UndoBar({
  state,
  onDone,
  overTabBar = true,
}: {
  state: UndoState;
  onDone: () => void;
  /** false on screens pushed over the tabs (no tab bar to clear) */
  overTabBar?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!state) return;
    let live = true;
    let t = setTimeout(onDone, SHOW_MS);
    // Android's "time to take action" setting: longer for people who need it to reach Undo
    AccessibilityInfo.getRecommendedTimeoutMillis(SHOW_MS).then(
      (ms) => {
        if (!live || !(ms > SHOW_MS)) return;
        clearTimeout(t);
        t = setTimeout(onDone, ms);
      },
      () => {},
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [state, onDone]);
  if (!state) return null;
  return (
    <Animated.View
      key={state.key}
      entering={FadeInDown.springify()}
      exiting={FadeOutDown}
      style={[
        styles.wrap,
        { bottom: insets.bottom + (overTabBar ? TAB_BAR_GAP + TAB_BAR_HEIGHT : 0) + space.xs },
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.bar, { backgroundColor: c.inkTile }]}>
        <Text variant="body" color="onInkTile" numberOfLines={2} style={styles.message}>
          {state.message}
        </Text>
        <PressableScale
          haptic
          hitSlop={14}
          accessibilityLabel={strings.fuel.undo}
          onPress={() => {
            state.undo();
            onDone();
          }}
        >
          <Text variant="verb" color="streak">
            {strings.fuel.undo}
          </Text>
        </PressableScale>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: bento.side, right: bento.side },
  bar: {
    minHeight: 52,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  message: { flex: 1 },
});
