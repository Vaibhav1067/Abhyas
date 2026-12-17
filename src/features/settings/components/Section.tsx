import { CaretLeft } from 'phosphor-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Headline, Text } from '@/ui/Text';

/** A labelled group of controls with an optional note under the label. */
export function Section({
  label,
  note,
  children,
}: {
  label: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text variant="label" color="ink2" accessibilityRole="header">
        {label}
      </Text>
      {note ? (
        <Text variant="caption" color="ink2">
          {note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Back arrow above a headline, for screens pushed over the tabs. */
export function BackHeader({ title }: { title: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.header}>
      <PressableScale
        hitSlop={12}
        accessibilityLabel={strings.a11y.back}
        onPress={() => router.back()}
      >
        <CaretLeft size={24} weight="bold" color={c.ink} />
      </PressableScale>
      <Headline>{title}</Headline>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.xs, marginTop: space.md },
  header: { gap: space.sm, marginBottom: space.xs },
});
