import { MagnifyingGlass } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';
import { BentoCol, BentoRow, BentoTile } from '@/ui/BentoTile';
import { Text } from '@/ui/Text';

export type QuickAction = 'protein' | 'eggs' | 'whey' | 'search';

const QUICK: { action: QuickAction; label: string; tone: keyof ColorTokens }[] = [
  { action: 'protein', label: strings.fuel.quick.protein, tone: 'dsaTile' },
  { action: 'eggs', label: strings.fuel.quick.eggs, tone: 'habitTile' },
  { action: 'whey', label: strings.fuel.quick.whey, tone: 'waterTile' },
];

/** Big colourful quick-add tiles: a column beside the Fuel lamp, or a 2 × 2 grid in a sheet. */
export function QuickAddTiles({
  layout = 'column',
  onPick,
}: {
  layout?: 'column' | 'grid';
  onPick?: (action: QuickAction) => void;
}) {
  const { c } = useTheme();
  const tiles = [
    ...QUICK.map((q) => (
      <BentoTile
        key={q.action}
        tone={q.tone}
        accessibilityLabel={q.label}
        onPress={() => onPick?.(q.action)}
      >
        <Text variant="title" color="onTile" style={styles.verb}>
          {q.label}
        </Text>
      </BentoTile>
    )),
    <BentoTile
      key="search"
      accessibilityLabel={strings.fuel.quick.search}
      onPress={() => onPick?.('search')}
    >
      <View style={styles.search}>
        <Text variant="verb" color="onTile">
          {strings.fuel.quick.search}
        </Text>
        <MagnifyingGlass size={24} weight="bold" color={c.onTile} />
      </View>
    </BentoTile>,
  ];

  if (layout === 'column') return <BentoCol>{tiles}</BentoCol>;
  return (
    <View style={styles.grid}>
      <BentoRow>{tiles.slice(0, 2)}</BentoRow>
      <BentoRow>{tiles.slice(2)}</BentoRow>
    </View>
  );
}

const styles = StyleSheet.create({
  verb: { marginTop: 'auto' },
  search: { marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between' },
  grid: { gap: 8 },
});
