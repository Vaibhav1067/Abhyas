import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { router, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SetType } from '@/domain/lifting';
import { parseQuickLog, quickSets } from '@/domain/quicklog';
import { defaultPlates } from '@/domain/split';
import { attempt, done } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useFocused } from '@/ui/useFocused';
import { useToday } from '@/utils/useToday';

import { type CardAction, ExerciseCard, setLabels } from './components/ExerciseCard';
import { RestBar } from './components/RestBar';
import { SetSheet } from './components/SetSheet';
import {
  addWarmups,
  closeEdit,
  discardWorkout,
  duplicateSet,
  finishWorkout,
  moveWorkoutExercise,
  quickLog,
  setCompleted,
  setExerciseNote,
  type SetRow,
  setSetDeleted,
  setWorkoutExerciseDeleted,
  setWorkoutMeta,
  updateSet,
  useActiveWorkout,
  usePlates,
  usePreviousSets,
  useWorkout,
  type WorkoutExerciseView,
} from './repo';
import { startRest, stopRest } from './restTimer';
import { clock, useNow } from './useNow';

/** One array for "no previous session", so a card without one doesn't re-render. */
const NO_SETS: SetRow[] = [];

const NEXT_TYPE: Record<SetType, SetType> = {
  normal: 'warmup',
  warmup: 'drop',
  drop: 'failure',
  failure: 'normal',
};

function SessionClock({ startedAt }: { startedAt: number }) {
  const now = useNow(1000, useFocused());
  const t = clock(now - startedAt);
  return <DotNumber value={t} size={34} accessibilityLabel={`${strings.workout.elapsed} ${t}`} />;
}

/** Quick log (spec §7.2.1 C): one line like "4 × 10 @ 50" becomes ticked sets. */
function QuickLogForm({ item, onDone }: { item: WorkoutExerciseView; onDone: () => void }) {
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const q = parseQuickLog(text);
  const fits = q ? quickSets(q, item.exercise.type, false) !== null : false;
  const error = !tried
    ? undefined
    : !q
      ? strings.quickLog.invalid
      : !fits
        ? strings.quickLog.misfit
        : undefined;
  return (
    <View style={styles.sheet}>
      <Text variant="verb">{item.exercise.name}</Text>
      <Field
        label={strings.quickLog.label}
        hint={strings.quickLog.hint}
        input={BottomSheetTextInput}
        value={text}
        autoFocus
        autoCorrect={false}
        maxLength={40}
        error={error}
        onChangeText={(t) => {
          setText(t);
          setTried(false);
        }}
      />
      <Button
        label={strings.quickLog.log}
        tone="sessionTile"
        onTone="onSession"
        onPress={() => {
          setTried(true);
          if (!q || !fits) return;
          const pr = attempt(() => quickLog(item.id, q));
          if (pr === undefined) return;
          if (pr) haptics.success();
          onDone();
        }}
      />
    </View>
  );
}

/**
 * The live workout (spec §7.2.1 C). Every tap writes to the DB, so a killed app resumes here.
 * With an `id` of a finished workout it is the editor of that past session instead: no clock or
 * rest timer, and leaving it tidies the session (unticked sets go, records are re-judged).
 */
export function WorkoutScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { settings } = useSettings();
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const { workout: running, loaded: runLoaded } = useActiveWorkout();
  const { workout, exercises, loaded } = useWorkout(editId ?? running?.id);
  // only an explicit id is an edit: the live workout turns 'done' on Finish and must not be tidied
  const pastEdit = !!editId && workout?.status === 'done';
  const pastId = pastEdit ? workout.id : null;
  useEffect(() => {
    if (!pastId) return;
    return () => {
      attempt(() => closeEdit(pastId));
    };
  }, [pastId]);
  // leaving drops unticked sets: ask first when one of them holds numbers (a silent loss otherwise)
  const filled = useMemo(
    () =>
      exercises.flatMap((e) =>
        e.sets.filter(
          (s) => !s.completed && !!(s.weightKg || s.reps || s.addedOrAssistKg || s.durationSec),
        ),
      ),
    [exercises],
  );
  const navigation = useNavigation();
  // the chosen exit runs after the guard is off, or dispatching it would be blocked again
  const [exit, setExit] = useState<Parameters<typeof navigation.dispatch>[0] | null>(null);
  usePreventRemove(pastEdit && filled.length > 0 && !exit, ({ data }) =>
    Alert.alert(strings.workout.leaveTitle, strings.workout.leaveBody, [
      {
        text: strings.workout.keepDone,
        onPress: () => {
          attempt(() => filled.forEach((s) => setCompleted(s.id, true)));
          setExit(data.action);
        },
      },
      {
        text: strings.workout.dropOpen,
        style: 'destructive',
        onPress: () => setExit(data.action),
      },
    ]),
  );
  useEffect(() => {
    if (exit) navigation.dispatch(exit);
  }, [exit, navigation]);

  const quickSheet = useRef<SheetRef>(null);
  const [quickItem, setQuickItem] = useState<WorkoutExerciseView | null>(null);
  const ids = useMemo(() => exercises.map((e) => e.exerciseId), [exercises]);
  const previous = usePreviousSets(ids, workout?.startedAt ?? 0);
  const gymPlates = usePlates();
  const plates = gymPlates.length ? gymPlates : defaultPlates();
  const sheet = useRef<SheetRef>(null);
  const [editing, setEditing] = useState<{ weId: string; setId: string } | null>(null);
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const [notes, setNotes] = useState<string | null>(null);

  const editingSet = editing
    ? exercises.find((e) => e.id === editing.weId)?.sets.find((s) => s.id === editing.setId)
    : undefined;
  const editingItem = editing ? exercises.find((e) => e.id === editing.weId) : undefined;
  const editingExercise = editingItem?.exercise;
  const editingLabel =
    editingItem && editingSet
      ? setLabels(editingItem.sets)[editingItem.sets.indexOf(editingSet)]
      : '';
  // the warm-up ramp is for the first heavy barbell lift only
  const warmUpId = exercises.find(
    (e) => e.exercise.equipment === 'barbell' && e.exercise.type === 'weight_reps',
  )?.id;

  const onTick = useCallback(
    (s: SetRow) => {
      const r = attempt(() => setCompleted(s.id, !s.completed));
      if (!r) return;
      if (s.completed || pastEdit) return;
      if (r.restSec) void startRest(r.restSec);
    },
    [pastEdit],
  );

  const onEdit = useCallback((s: SetRow) => {
    setEditing({ weId: s.workoutExerciseId, setId: s.id });
    sheet.current?.present();
  }, []);

  const onCycleType = useCallback(
    (s: SetRow) => attempt(() => updateSet(s.id, { setType: NEXT_TYPE[s.setType] })),
    [],
  );
  const onAddSet = useCallback((weId: string) => attempt(() => duplicateSet(weId)), []);
  const onNote = useCallback(
    (weId: string, note: string) => attempt(() => setExerciseNote(weId, note)),
    [],
  );

  const removeSet = (setId: string) => {
    sheet.current?.dismiss();
    if (!done(() => setSetDeleted(setId, true))) return;
    setUndo(
      undoState(strings.workout.setRemoved, () => attempt(() => setSetDeleted(setId, false))),
    );
  };

  const onAction = useCallback(
    (item: WorkoutExerciseView, action: CardAction) => {
      switch (action) {
        case 'quick':
          setQuickItem(item);
          quickSheet.current?.present();
          return;
        case 'replace':
          return router.push({
            pathname: '/train/library',
            params: { mode: 'replace', id: item.id },
          });
        case 'up':
        case 'down':
          return attempt(() => moveWorkoutExercise(item.id, action === 'up' ? -1 : 1));
        case 'warmups':
          if (!attempt(() => addWarmups(item.id, plates))) Alert.alert(strings.workout.warmupsNone);
          return;
        case 'remove':
          if (!done(() => setWorkoutExerciseDeleted(item.id, true))) return;
          setUndo(
            undoState(strings.workout.exerciseRemoved(item.exercise.name), () =>
              attempt(() => setWorkoutExerciseDeleted(item.id, false)),
            ),
          );
      }
    },
    [plates],
  );

  function finish() {
    if (!workout) return;
    Alert.alert(strings.workout.finishTitle, strings.workout.finishBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.workout.finish,
        onPress: () => {
          const saved = attempt(() => finishWorkout(workout.id, settings.trainPlan.overrides));
          if (saved === undefined) return;
          void stopRest();
          // nothing ticked: the workout was discarded, there is no summary to show
          if (!saved) return router.back();
          router.replace({ pathname: '/train/summary', params: { id: workout.id } });
        },
      },
    ]);
  }

  function discard() {
    if (!workout) return;
    Alert.alert(strings.workout.discardTitle, strings.workout.discardBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.workout.discard,
        style: 'destructive',
        onPress: () => {
          if (!done(() => discardWorkout(workout.id))) return;
          void stopRest();
          router.back();
        },
      },
    ]);
  }

  if (runLoaded && !running && !editId) {
    return (
      <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
        <View style={styles.pad}>
          <BackHeader title={strings.workout.noWorkout} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={exercises}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={4}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 120 }]}
        renderItem={({ item, index }) => (
          <ExerciseCard
            item={item}
            first={index === 0}
            last={index === exercises.length - 1}
            previous={previous.get(item.exerciseId) ?? NO_SETS}
            canWarmUp={item.id === warmUpId && !item.sets.some((s) => s.setType === 'warmup')}
            onTick={onTick}
            onEdit={onEdit}
            onCycleType={onCycleType}
            onAddSet={onAddSet}
            onAction={onAction}
            onNote={onNote}
            timer={settings.setTimer}
          />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <BackHeader
              title={
                pastEdit
                  ? strings.workout.editTitle(dayLabel(workout.day, today))
                  : strings.workout.title
              }
            />
            {pastEdit ? (
              <View style={styles.row}>
                <Text variant="body" color="ink2" style={styles.flex}>
                  {strings.workout.editNote}
                </Text>
                <Button
                  label={strings.workout.save}
                  tone="sessionTile"
                  onTone="onSession"
                  onPress={() => router.back()}
                  style={styles.finish}
                />
              </View>
            ) : (
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="label" color="ink2">
                    {strings.workout.elapsed}
                  </Text>
                  {workout ? <SessionClock startedAt={workout.startedAt} /> : null}
                </View>
                <Button
                  label={strings.workout.finish}
                  tone="sessionTile"
                  onTone="onSession"
                  onPress={finish}
                  style={styles.finish}
                />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          // `workout` too: while the running one is looked up, an empty id counts as loaded
          loaded && workout ? (
            <EmptyState
              note={strings.workout.empty}
              onPress={() =>
                router.push({ pathname: '/train/library', params: { mode: 'add', id: workout.id } })
              }
            />
          ) : undefined
        }
        ListFooterComponent={
          workout ? (
            <View style={styles.footer}>
              <Button
                label={strings.workout.addExercise}
                tone="tile"
                onTone="ink"
                onPress={() =>
                  router.push({
                    pathname: '/train/library',
                    params: { mode: 'add', id: workout.id },
                  })
                }
              />
              <Field
                label={strings.workout.workoutNote}
                value={notes ?? workout.notes ?? ''}
                maxLength={500}
                multiline
                onChangeText={setNotes}
                onEndEditing={() =>
                  notes !== null && attempt(() => setWorkoutMeta(workout.id, { notes }))
                }
              />
              {pastEdit ? null : (
                <Button
                  label={strings.workout.discard}
                  tone="tile"
                  onTone="alertText"
                  onPress={discard}
                />
              )}
            </View>
          ) : undefined
        }
      />
      {pastEdit ? null : <RestBar endsAt={settings.restTimer?.endsAt ?? null} />}
      <Sheet ref={quickSheet} title={strings.quickLog.title}>
        {quickItem ? (
          <QuickLogForm
            key={quickItem.id}
            item={quickItem}
            onDone={() => quickSheet.current?.dismiss()}
          />
        ) : (
          <View />
        )}
      </Sheet>
      <Sheet ref={sheet} title={strings.workout.setSheet(editingLabel)}>
        {editingSet && editingExercise ? (
          <SetSheet
            key={editingSet.id}
            set={editingSet}
            exercise={editingExercise}
            plates={plates}
            onDuplicate={() => {
              sheet.current?.dismiss();
              attempt(() => duplicateSet(editingSet.workoutExerciseId, editingSet.id));
            }}
            onRemove={() => removeSet(editingSet.id)}
            onDone={() => sheet.current?.dismiss()}
          />
        ) : (
          <View />
        )}
      </Sheet>
      {/* the rest bar sits where a tab bar would: clear it the same way */}
      <UndoBar state={undo} onDone={clearUndo} overTabBar={!pastEdit && !!settings.restTimer} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: bento.side },
  list: { paddingHorizontal: bento.side, gap: bento.gap },
  header: { gap: space.xs, marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  flex: { flex: 1 },
  finish: { minWidth: 140 },
  footer: { gap: space.md, marginTop: space.md },
  sheet: { gap: space.sm },
});
