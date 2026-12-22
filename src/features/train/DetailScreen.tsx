import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatSet, isWorkingDone, workoutSummary } from '@/domain/lifting';
import { done } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import { setWorkoutDeleted, useWorkout, type WorkoutExerciseView } from './repo';
import { Card } from './components/Card';
import { kg } from './useNow';

/** A finished workout: its numbers and every set, with Edit and Delete (spec §7.2 history). */
export function DetailScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workout, exercises, loaded } = useWorkout(id);
  const today = useToday();
  const summary = useMemo(
    () =>
      workout
        ? workoutSummary(
            exercises.map((e) => ({
              type: e.exercise.type,
              primaryMuscle: e.exercise.primaryMuscle,
              sets: e.sets,
            })),
            workout.startedAt,
            workout.endedAt ?? workout.startedAt,
          )
        : null,
    [workout, exercises],
  );

  function remove() {
    if (!workout) return;
    Alert.alert(strings.detail.deleteTitle, strings.detail.deleteBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.detail.delete,
        style: 'destructive',
        onPress: () => {
          if (done(() => setWorkoutDeleted(workout.id, true))) router.back();
        },
      },
    ]);
  }

  const renderItem = ({ item }: { item: WorkoutExerciseView }) => (
    <Card>
      <PressableScale
        onPress={() =>
          router.push({ pathname: '/train/progress', params: { id: item.exerciseId } })
        }
        accessibilityRole="button"
        accessibilityLabel={item.exercise.name}
        accessibilityHint={strings.progress.open}
      >
        <Text variant="verb">{item.exercise.name}</Text>
      </PressableScale>
      {item.sets.map((s) => (
        <View key={s.id} style={styles.set}>
          <Text variant="body" color={isWorkingDone(s) ? 'ink' : 'ink2'} tabular>
            {formatSet(s, item.exercise.type)}
          </Text>
          {s.isPrWeight || s.isPrE1rm || s.isPrReps ? (
            <Text variant="label" color="alertText">
              {strings.detail.best}
            </Text>
          ) : null}
        </View>
      ))}
    </Card>
  );

  const title = workout ? `${dayLabel(workout.day, today)}.` : '';
  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={exercises}
        keyExtractor={(e) => e.id}
        renderItem={renderItem}
        initialNumToRender={6}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={title} />
            {summary ? (
              <BentoRow>
                <BentoTile>
                  <Text variant="label" color="ink2">
                    {strings.summary.sets}
                  </Text>
                  <DotNumber value={summary.sets} size={34} />
                </BentoTile>
                <BentoTile>
                  <Text variant="label" color="ink2">
                    {strings.summary.volume}
                  </Text>
                  <DotNumber value={kg(summary.volumeKg)} size={34} />
                </BentoTile>
              </BentoRow>
            ) : null}
            {workout?.notes ? (
              <Text variant="body" color="ink2">
                {workout.notes}
              </Text>
            ) : null}
            <BentoRow>
              <Button
                label={strings.detail.edit}
                tone="sessionTile"
                onTone="onSession"
                style={styles.flex}
                onPress={() =>
                  workout && router.push({ pathname: '/train/workout', params: { id: workout.id } })
                }
              />
              <Button
                label={strings.detail.delete}
                tone="tile"
                onTone="alertText"
                style={styles.flex}
                onPress={remove}
              />
            </BentoRow>
          </View>
        }
        ListEmptyComponent={loaded ? <EmptyState note={strings.history.empty} /> : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side, gap: bento.gap },
  top: { gap: bento.gap, marginBottom: space.xs },
  set: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xxs },
  flex: { flex: 1 },
});
