import { StyleSheet, View } from 'react-native';

import { withAlpha } from '@/theme/color';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';

import { useSpoken } from './spoken';

const DOT = 10;
const GAP = 4;
/** level 1–4 → opacity of the lit colour; level 0 is an unlit dot */
const STEPS = [0, 0.35, 0.6, 0.8, 1];

type Props = {
  /** one level (0–4) per day, oldest first; laid out in columns of 7 */
  levels: number[];
  /** index into `levels` to ring in red */
  todayIndex?: number;
  tone?: keyof ColorTokens;
  accessibilityLabel: string;
};

/** Contribution heatmap as a dot-matrix: 10 px dots, gap 4, today ringed with the red signal. */
export function Heatmap({
  levels,
  todayIndex = levels.length - 1,
  tone = 'ink',
  accessibilityLabel,
}: Props) {
  const { c } = useTheme();
  const spoken = useSpoken(accessibilityLabel, 'image');
  const weeks: number[][] = [];
  for (let i = 0; i < levels.length; i += 7) weeks.push(levels.slice(i, i + 7));

  return (
    <View style={styles.grid} {...spoken}>
      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((level, d) => {
            const step = STEPS[Math.max(0, Math.min(4, Math.round(level)))];
            return (
              <View
                key={d}
                style={[
                  styles.dot,
                  { backgroundColor: step === 0 ? c.dotOff : withAlpha(c[tone], step) },
                  w * 7 + d === todayIndex && { borderWidth: 2, borderColor: c.alert },
                ]}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: GAP },
  week: { gap: GAP },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
