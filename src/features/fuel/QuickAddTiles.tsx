import { MagnifyingGlass } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';
import { BentoCol, BentoRow, BentoTile } from '@/ui/BentoTile';
import { Text } from '@/ui/Text';

const QUICK: { label: string; tone: keyof ColorTokens; grams: number }[] = [
  { label: strings.fuel.quick.ten, tone: 'dsaTile', grams: 10 },
  { label: strings.fuel.quick.eggs, tone: 'habitTile', grams: 12 },
  { label: strings.fuel.quick.whey, tone: 'waterTile', grams: 24 },
];

/** Big colourful quick-add tiles: a column beside the Fuel lamp, or a 2 × 2 grid in a sheet. */
export function QuickAddTiles({
  layout = 'column',
  onAdd,
}: {
  layout?: 'column' | 'grid';
  onAdd?: (grams: number) => void;
}) {
  const { c } = useTheme();
  const tiles = [
    ...QUICK.map((q) => (
      <BentoTile
        key={q.label}
        tone={q.tone}
        accessibilityLabel={q.label}
        onPress={() => {
          haptics.pour();
          onAdd?.(q.grams);
        }}
      >
        <Text variant="title" color="onTile" style={styles.verb}>
          {q.label}
        </Text>
      </BentoTile>
    )),
    <BentoTile key="search" accessibilityLabel={strings.fuel.quick.search} onPress={() => {}}>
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
