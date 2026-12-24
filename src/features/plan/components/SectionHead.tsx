import { StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';

import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** The head of a group on Plan: its name, a quiet way to everything behind it, and one action. */
export function SectionHead({
  title,
  note,
  link,
  children,
}: {
  title: string;
  note?: string | null;
  link?: { label: string; onPress: () => void };
  children?: ReactNode;
}) {
  return (
    <View style={styles.head}>
      <View accessible accessibilityRole="header" style={styles.title}>
        <Text variant="title">{title}</Text>
        {note ? (
          <Text variant="caption" color="ink2">
            {note}
          </Text>
        ) : null}
      </View>
      {link ? (
        <PressableScale haptic onPress={link.onPress} style={styles.link}>
          <Text variant="caption" color="ink2">
            {link.label}
          </Text>
        </PressableScale>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.xs },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xxs },
});
