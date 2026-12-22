import { StyleSheet } from 'react-native';

import { space } from '@/theme/tokens';
import { Text } from '@/ui/Text';

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="label" color="ink2" style={styles.label} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({ label: { marginTop: space.md } });
