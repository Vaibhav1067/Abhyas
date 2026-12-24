import type { ComponentProps, Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { Heatmap } from '@/ui/Heatmap';
import { LineChart } from '@/ui/LineChart';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

const t = strings.code;
const LEVELS = ['easy', 'medium', 'hard'] as const;
const CHART = 200;

type Props = {
  ref?: Ref<SheetRef>;
  split: Record<(typeof LEVELS)[number], number>;
  streak: number;
  heat: ComponentProps<typeof Heatmap>['levels'];
  /** the heatmap goes back this far */
  weeks: number;
  /** problems a day to be on time; null at the summit */
  perDay: number | null;
  burn: { actual: number[]; plan: number[] };
  solved: number;
};

/** The numbers behind the climb: what was solved, how steadily, and how it stands to the plan. */
export function ProgressSheet({ ref, split, streak, heat, weeks, perDay, burn, solved }: Props) {
  const planned = burn.plan[Math.max(0, burn.actual.length - 1)] ?? 0;
  const figure = (label: string, value: number | string) => (
    <View key={label} accessible accessibilityLabel={`${label}, ${value}`} style={styles.figure}>
      <DotNumber value={value} size={34} />
      <Text variant="label" color="ink2">
        {label}
      </Text>
    </View>
  );
  return (
    <Sheet ref={ref} title={`${t.progress}.`}>
      <View style={styles.body}>
        <View style={styles.row}>{LEVELS.map((d) => figure(t.split[d], split[d]))}</View>
        <View style={styles.row}>
          {figure(t.streak, streak)}
          {perDay === null ? null : figure(t.pace, perDay.toFixed(1))}
        </View>
        <Heatmap levels={heat} accessibilityLabel={t.heatmapLabel(weeks)} />
        {burn.actual.length > 1 ? (
          <View>
            <Text variant="label" color="ink2">
              {t.burnUp}
            </Text>
            <LineChart
              data={burn.actual}
              plan={burn.plan}
              height={CHART}
              accessibilityLabel={t.burnUpLabel(solved, Math.round(planned))}
            />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  row: { flexDirection: 'row' },
  figure: { width: '33.3%', gap: 2 },
});
