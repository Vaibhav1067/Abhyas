import { StyleSheet, View } from 'react-native';

import { proteinMet } from '@/domain/fuel';
import {
  type DailyData,
  daysIn,
  joinGaps,
  type Metric,
  metricOver,
  type Range,
  type TrendRange,
  trendSeries,
} from '@/domain/insights';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BarChart } from '@/ui/BarChart';
import { BentoTile } from '@/ui/BentoTile';
import { LineChart } from '@/ui/LineChart';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { metricText, rangeText } from '../format';

const s = strings.insights;
const CHART_HEIGHT = 150;

type Props = {
  metric: Metric;
  data: DailyData;
  range: TrendRange;
  buckets: Range[];
  today: DayKey;
  /** that day's own protein goal */
  proteinGoalOn: (day: DayKey) => number;
};

/** One metric over 30 or 90 days. Habits are a rate, so a line; everything else is bars. */
export function TrendTile({ metric, data, range, buckets, today, proteinGoalOn }: Props) {
  const series = trendSeries(data, metric, buckets, today);
  const whole = { from: buckets[0].from, to: today };
  const total = metricOver(data, metric, whole, today);
  const peak = Math.max(0, ...series.map((v) => v ?? 0));
  const line = metric === 'habits' ? joinGaps(series) : null;
  const empty = metric === 'habits' ? !line : peak === 0;

  // today can be all there is: the range then has no average yet, but the chart has a bar
  const totalText = metricText(metric, total ?? (empty ? null : peak));
  const when = (i: number) => rangeText(buckets[i], today);
  const latest = series.findLastIndex((v) => v !== null);
  const label = empty
    ? `${s.metrics[metric]}. ${s.noTrend}`
    : s.trendLabel(s.metrics[metric], s.ranges[range], totalText, s.metricNote[metric]) +
      s.trendPeak(
        metricText(metric, peak),
        when(series.indexOf(peak)),
        metricText(metric, series[latest]),
      );

  function goalOver(bucket: Range): number {
    if (metric !== 'protein') return 0;
    const goals = daysIn(bucket).map(proteinGoalOn);
    return goals.reduce((t, g) => t + g, 0) / goals.length;
  }

  return (
    <BentoTile rows={empty ? 1 : 3} accessibilityLabel={label}>
      <View style={styles.head}>
        <Text variant="label" color="onTile2">
          {s.metrics[metric]}
        </Text>
        {empty ? null : (
          <Text variant="label" color="onTile2">
            {range === '30' ? s.perDay : s.perWeek}
          </Text>
        )}
      </View>
      {empty ? (
        <Text variant="body" color="onTile2" style={styles.bottom}>
          {s.noTrend}
        </Text>
      ) : (
        <>
          <Text variant="title" color="onTile" tabular>
            {totalText}
          </Text>
          <Text variant="caption" color="onTile2" numberOfLines={1}>
            {s.metricNote[metric]}
          </Text>
          <View style={styles.bottom}>
            {line ? (
              <LineChart
                data={line.values}
                xLabels={(line.start === line.end ? [line.end] : [line.start, line.end]).map(when)}
                height={CHART_HEIGHT}
                format={(n) => String(Math.round(n))}
                accessibilityLabel={label}
              />
            ) : (
              <BarChart
                data={series.map((v, i) => {
                  const goal = goalOver(buckets[i]);
                  return { value: v ?? 0, goal, hit: proteinMet(v ?? 0, goal) };
                })}
                xLabels={[when(0), when(buckets.length - 1)]}
                height={CHART_HEIGHT}
                accessibilityLabel={label}
              />
            )}
          </View>
        </>
      )}
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  bottom: { marginTop: 'auto' },
});
