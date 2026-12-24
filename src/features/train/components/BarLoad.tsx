import { StyleSheet, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import { plateLoad } from '@/domain/lifting';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, space } from '@/theme/tokens';
import { Chip, ChipRow } from '@/ui/Choice';
import { Text } from '@/ui/Text';

import { kg } from '../useNow';

const w = strings.workout;

/** As big as they look next to each other in a gym: 25 and 20 are full size, 1.25 is a coin. */
const size = (plate: number) => ({
  height: Math.min(48, 16 + plate * 1.6),
  width: Math.min(12, 5 + plate * 0.3),
});

type Props = {
  /** the whole barbell, kg */
  total: number;
  plates: { kg: number; count: number }[];
  color?: keyof ColorTokens;
  color2?: keyof ColorTokens;
  /** offers the nearest weights that can be loaded; without it they are only named */
  onUse?: (kg: number) => void;
};

/** One end of the bar with the plates that go on it, heaviest first, and their names. */
export function BarLoad({ total, plates, color = 'ink', color2 = 'ink2', onUse }: Props) {
  const { c } = useTheme();
  const r = plateLoad(total, plates);
  if (!r.ok) {
    const near = [r.below, r.above].filter((n) => n !== null);
    return (
      <View style={styles.gap}>
        <Text variant="caption" color={color2}>
          {w.platesImpossible(r.below ? kg(r.below) : '', r.above ? kg(r.above) : '')}
        </Text>
        {onUse ? (
          <ChipRow>
            {near.map((n) => (
              <Chip
                key={n}
                role="button"
                label={w.use(kg(n))}
                selected={false}
                onPress={() => onUse(n)}
              />
            ))}
          </ChipRow>
        ) : null}
      </View>
    );
  }
  const names = r.perSide.map(kg).join(' · ');
  const steel = { backgroundColor: c[color] };
  return (
    <View
      accessible
      accessibilityLabel={names ? `${w.plates} ${r.perSide.map(kg).join(', ')}` : w.platesBar}
      style={styles.row}
    >
      <View style={styles.bar}>
        <View style={[styles.shaft, steel]} />
        <View style={[styles.collar, steel]} />
        {r.perSide.map((p, i) => (
          <Animated.View
            // a plate that stays on keeps its place; only a new one slides on
            key={`${i}-${p}`}
            entering={FadeInRight.duration(160)}
            style={[styles.plate, steel, size(p)]}
          />
        ))}
        <View style={[styles.sleeve, steel]} />
      </View>
      <View style={styles.names}>
        <Text variant="body" color={color} tabular numberOfLines={2}>
          {names || w.platesBar}
        </Text>
        {names ? (
          <Text variant="caption" color={color2}>
            {w.eachSide}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  shaft: { width: 28, height: 5, borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  collar: { width: 5, height: 16, borderRadius: 2 },
  plate: { borderRadius: 3 },
  sleeve: { width: 16, height: 8, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  names: { flexShrink: 1 },
});
