import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { exerciseSessions } from '@/domain/progress';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { bento, space } from '@/theme/tokens';
import { BarChart } from '@/ui/BarChart';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { LineChart } from '@/ui/LineChart';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import { Card } from './components/Card';
import { useExercise, useExerciseSets } from './repo';
import { kg } from './useNow';

const SHOWN = 12;

/** One exercise over time (spec §7.2): e1RM (or top load), best set and volume per session. */
export function ProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = useExercise(id);
  const { list, loaded } = useExerciseSets(id);
  const today = useToday();
  const type = exercise?.type ?? 'weight_reps';
  const points = useMemo(() => exerciseSessions(list, type), [list, type]);
  const shown = points.slice(-SHOWN);
  const p = strings.progress;
  const name = exercise?.name ?? '';
  // bodyweight moves have no e1RM: their line is the top set's added load
  const lifts = type === 'weight_reps';
  const best = points.reduce<(typeof points)[number]['bestSet']>((b, x) => {
    const s = x.bestSet;
    if (!s) return b;
    return !b || s.load > b.load || (s.load === b.load && s.reps > b.reps) ? s : b;
  }, null);
  const line = shown.map((x) => (lifts ? x.bestE1rm : (x.bestSet?.load ?? 0)));
  const trend = (label: string, values: number[]) =>
    p.trend(label, kg(values[0]), kg(values[values.length - 1]));
  const axis = shown.length
    ? [dayLabel(shown[0].day, today), dayLabel(shown[shown.length - 1].day, today)]
    : [];

  return (
    <Screen>
      <View style={styles.top}>
        <BackHeader title={`${name}.`} />
      </View>
      {loaded && !points.length ? (
        <EmptyState note={p.empty} />
      ) : (
        <View style={styles.gap}>
          <BentoRow>
            <BentoTile>
              <Text variant="label" color="ink2">
                {p.bestSet}
              </Text>
              <Text variant="verb" tabular style={styles.bottom}>
                {best ? `${kg(best.load)} × ${best.reps}` : '–'}
              </Text>
            </BentoTile>
            <BentoTile>
              <Text variant="label" color="ink2">
                {p.sessions(points.length)}
              </Text>
              <View style={styles.bottom}>
                <DotNumber value={points.length} size={34} />
              </View>
            </BentoTile>
          </BentoRow>
          {shown.length > 1 ? (
            <Card>
              <Text variant="label" color="ink2">
                {lifts ? p.e1rm : p.topLoad}
              </Text>
              <LineChart
                data={line}
                xLabels={axis}
                format={kg}
                accessibilityLabel={trend(lifts ? p.e1rmLabel(name) : p.topLoadLabel(name), line)}
              />
            </Card>
          ) : null}
          <Card>
            <Text variant="label" color="ink2">
              {p.volume}
            </Text>
            <BarChart
              height={140}
              data={shown.map((x) => ({ value: x.volumeKg, goal: 0, hit: false }))}
              xLabels={axis}
              accessibilityLabel={trend(
                p.volumeLabel(name),
                shown.map((x) => x.volumeKg),
              )}
            />
          </Card>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: space.xs, marginBottom: space.xs },
  gap: { gap: bento.gap },
  bottom: { marginTop: 'auto' },
});
