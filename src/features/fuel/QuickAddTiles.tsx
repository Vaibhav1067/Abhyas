import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { bento } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Text } from '@/ui/Text';

export type QuickAction = 'protein' | 'eggs' | 'whey' | 'search';

/** The quick ways to add protein, as a 2 × 2 grid in a sheet. */
export function QuickAddTiles({ onPick }: { onPick?: (action: QuickAction) => void }) {
  const tile = (action: QuickAction) => (
    <BentoTile accessibilityLabel={strings.fuel.quick[action]} onPress={() => onPick?.(action)}>
      <Text variant="title" color="onTile" style={styles.verb}>
        {strings.fuel.quick[action]}
      </Text>
    </BentoTile>
  );
  return (
    <View style={styles.grid}>
      <BentoRow>
        {tile('protein')}
        {tile('eggs')}
      </BentoRow>
      <BentoRow>
        {tile('whey')}
        {tile('search')}
      </BentoRow>
    </View>
  );
}

const styles = StyleSheet.create({
  verb: { marginTop: 'auto' },
  grid: { gap: bento.gap },
});
