import { StyleSheet, View } from 'react-native';

import type { MetricChange, weekSpans } from '@/domain/insights';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { HairlineList } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { changeText, metricText, rangeText } from '../format';

const s = strings.insights;

/** Each metric of a week with the week before it, and which days are being compared. */
export function WeekCompare({
  rows,
  spans,
  today,
}: {
  rows: MetricChange[];
  spans: ReturnType<typeof weekSpans>;
  today: DayKey;
}) {
  const now = rangeText(spans.now, today);
  const before = rangeText(spans.before, today);
  return (
    <View>
      <Text variant="caption" color="ink2">
        {spans.partial ? s.weekPartial(now, before) : s.weekFull(now, before)}
      </Text>
      <HairlineList>
        {rows.map((r) => {
          const value = metricText(r.key, r.now);
          const was = s.before(r.before === null ? s.none : metricText(r.key, r.before));
          const spoken = [
            `${s.metrics[r.key]}: ${r.now === null ? s.none : value}`,
            changeText(r, true),
            was,
          ];
          return (
            <View
              key={r.key}
              accessible
              accessibilityLabel={spoken.filter(Boolean).join(', ')}
              style={styles.row}
            >
              <View style={styles.name}>
                <Text variant="body" numberOfLines={1}>
                  {s.metrics[r.key]}
                </Text>
                <Text variant="caption" color="ink2" numberOfLines={1}>
                  {was}
                </Text>
              </View>
              <View style={styles.value}>
                <Text variant="verb" tabular>
                  {value}
                </Text>
                <Text variant="caption" color="ink2" tabular>
                  {changeText(r) ?? ''}
                </Text>
              </View>
            </View>
          );
        })}
      </HairlineList>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1, gap: 1 },
  value: { alignItems: 'flex-end', gap: 1 },
});
