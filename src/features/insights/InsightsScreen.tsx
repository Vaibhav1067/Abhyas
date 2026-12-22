import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  compareWeek,
  TREND_RANGES,
  trendBuckets,
  type TrendRange,
  visibleMetrics,
  weekSpans,
} from '@/domain/insights';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { weekStart } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { ScoreTile } from './components/ScoreTile';
import { TrendTile } from './components/TrendTile';
import { WeekCompare } from './components/WeekCompare';
import { useDailyData, useReviews, useTargets } from './repo';
import { useDayScore } from './useDayScore';

const s = strings.insights;

/** Insights: today's score and why, this week against the last, and the trends. */
export function InsightsScreen() {
  const today = useToday();
  const { settings } = useSettings();
  const score = useDayScore(today);
  const targets = useTargets();
  const { reviews } = useReviews();
  const [range, setRange] = useState<TrendRange>('30');
  const how = useRef<SheetRef>(null);

  const buckets = trendBuckets(range, today);
  // both ranges reach back past last Monday, so one read feeds the week and the charts
  const { data, loaded } = useDailyData({ from: buckets[0].from, to: today }, today);
  const metrics = visibleMetrics(settings.modules);
  const week = weekStart(today);
  const written = reviews.some((r) => r.weekStartDay === week);

  return (
    <Screen>
      <BackHeader title={s.title} />
      <ScoreTile {...score} modules={settings.modules} />
      <Button label={s.how} tone="tile" onTone="ink" onPress={() => how.current?.present()} />

      <BentoRow>
        <BentoTile
          tone="sessionTile"
          onPress={() => router.push('/insights/review')}
          accessibilityLabel={`${s.review}. ${written ? s.reviewEdit : s.reviewWrite}`}
        >
          <Text variant="label" color="onSession2">
            {s.review}
          </Text>
          <Text variant="verb" color="onSession" numberOfLines={2} style={styles.bottom}>
            {written ? s.reviewEdit : s.reviewWrite}
          </Text>
        </BentoTile>
        <BentoTile
          tone="habitTile"
          onPress={() => router.push('/insights/reviews')}
          accessibilityLabel={`${s.past}, ${s.pastCount(reviews.length)}`}
        >
          <Text variant="label" color="onTile2">
            {s.past}
          </Text>
          <Text variant="verb" color="onTile" style={styles.bottom}>
            {s.pastCount(reviews.length)}
          </Text>
        </BentoTile>
      </BentoRow>

      {loaded && targets.loaded && metrics.length ? (
        <>
          <Text variant="label" color="ink2" accessibilityRole="header" style={styles.section}>
            {s.week}
          </Text>
          <WeekCompare
            rows={compareWeek(data, metrics, week, today, targets.firstDay)}
            spans={weekSpans(week, today)}
            today={today}
          />
          <Text variant="label" color="ink2" accessibilityRole="header" style={styles.section}>
            {s.trends}
          </Text>
          <Segmented
            options={TREND_RANGES}
            value={range}
            onChange={setRange}
            labels={s.ranges}
            accessibilityLabel={s.trends}
          />
          {metrics.map((m) => (
            <TrendTile
              key={m}
              metric={m}
              data={data}
              range={range}
              buckets={buckets}
              today={today}
              proteinGoalOn={(day) => targets.on(day).proteinGoalG}
            />
          ))}
        </>
      ) : null}

      <Sheet ref={how} title={s.howSheet}>
        <View style={styles.sheet}>
          {s.howBody.map((line) => (
            <Text key={line} color="ink2">
              {line}
            </Text>
          ))}
          <Button label={s.changeWeights} onPress={() => router.push('/settings/score')} />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto' },
  section: { marginTop: space.md },
  sheet: { gap: space.sm },
});
