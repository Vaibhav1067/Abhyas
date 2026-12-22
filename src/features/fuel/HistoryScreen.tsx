import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { averageLogged, lastDays, proteinHistory, topSources } from '@/domain/fuel';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BarChart } from '@/ui/BarChart';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Segmented } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { weekStart } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { dayLabel } from './components/DayHeader';
import { useGoalsOn, useProteinByDay, useProteinByFood } from './repo';

const RANGES = ['14', '30'] as const;

/** Protein per day against each day's own goal, the 7-day average, goal hits, top sources. */
export function HistoryScreen() {
  const [range, setRange] = useState<(typeof RANGES)[number]>('14');
  const today = useToday();
  const days = lastDays(today, Number(range));
  const { totals, loaded } = useProteinByDay(days[0], today);
  const { goalsOn } = useGoalsOn();
  const history = proteinHistory(days, totals, (d) => goalsOn(d).proteinGoalG);
  const avg = averageLogged(history.slice(-7));
  const hits = history.filter((h) => h.hit).length;
  const sources = topSources(useProteinByFood(weekStart(today), today));

  return (
    <Screen>
      <BackHeader title={strings.fuel.historyTitle} />
      <Segmented
        options={RANGES}
        value={range}
        onChange={setRange}
        labels={{ '14': strings.fuel.range(14), '30': strings.fuel.range(30) }}
        accessibilityLabel={strings.fuel.history}
      />
      {loaded && !totals.length ? (
        <EmptyState note={strings.fuel.noHistory} onPress={() => router.push('/fuel/add')} />
      ) : (
        <>
          <BentoTile rows={3}>
            <BarChart
              data={history.map((h) => ({ value: h.proteinG, goal: h.goalG, hit: h.hit }))}
              xLabels={[dayLabel(days[0], today), dayLabel(today, today)]}
              height={210}
              accessibilityLabel={strings.fuel.chartLabel(days.length, hits)}
            />
          </BentoTile>
          <BentoRow>
            <BentoTile tone="proteinTile" rows={2}>
              <Text variant="label" color="onTile2">
                {strings.fuel.avg}
              </Text>
              <View style={styles.bottom}>
                <View style={styles.inline}>
                  {/* no logged days this week: a dash, not a misleading 0 g */}
                  <DotNumber value={avg ?? '-'} size={44} color="onTile" />
                  {avg != null && (
                    <Text variant="label" color="onTile">
                      {strings.units.g}
                    </Text>
                  )}
                </View>
                <Text variant="caption" color="onTile2">
                  {strings.fuel.avgNote}
                </Text>
              </View>
            </BentoTile>
            <BentoTile tone="dsaTile" rows={2}>
              <Text variant="label" color="onTile2">
                {strings.fuel.hit}
              </Text>
              <View style={[styles.bottom, styles.inline]}>
                <DotNumber value={hits} size={44} color="onTile" />
                <Text variant="label" color="onTile">
                  {strings.fuel.hitOf(days.length)}
                </Text>
              </View>
            </BentoTile>
          </BentoRow>
        </>
      )}

      <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
        {strings.fuel.topSources}
      </Text>
      {sources.length ? (
        <HairlineList>
          {sources.map((s) => (
            <Row
              key={s.foodId ?? 'quick'}
              title={s.name ?? strings.fuel.quickProtein}
              trailing={`${Math.round(s.proteinG)} ${strings.units.g}`}
            />
          ))}
        </HairlineList>
      ) : (
        <Text variant="body" color="ink2">
          {strings.fuel.noSources}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto' },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  section: { marginTop: space.md },
});
