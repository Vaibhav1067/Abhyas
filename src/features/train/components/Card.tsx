import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';

/** A bento-styled tile that grows with its content (charts, set lists), unlike the fixed grid tile. */
export function Card({ children, label }: { children: ReactNode; label?: string }) {
  const { c } = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: c.tile }]}
      accessible={label !== undefined}
      accessibilityLabel={label}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: bento.pad,
    gap: space.xs,
  },
});
