import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';

import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from './TabBar';

/**
 * A scrolling screen with bento side padding. The status-bar strip stays solid `bg` so content
 * never runs under the clock (edge-to-edge Android); the bottom clears the floating tab bar.
 */
export function Screen({ children, overlay }: { children: ReactNode; overlay?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, { backgroundColor: c.bg }]}>
      <ScrollView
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
      </ScrollView>
      <View
        pointerEvents="none"
        style={[styles.status, { height: insets.top, backgroundColor: c.bg }]}
      />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  status: { position: 'absolute', top: 0, left: 0, right: 0 },
});
