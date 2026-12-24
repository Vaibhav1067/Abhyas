import { router, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { Cards, CaretLeft, ListBullets } from 'phosphor-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SetType } from '@/domain/lifting';
import { defaultPlates } from '@/domain/split';
import { nextSet } from '@/domain/workoutFlow';
import { attempt, done } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { setSetting, useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { HairlineList, Row } from '@/ui/HairlineList';
import { HoldButton } from '@/ui/HoldButton';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useFocused } from '@/ui/useFocused';
import { useToday } from '@/utils/useToday';

import { ExerciseCard, setLabels } from './components/ExerciseCard';
import {
  type ExerciseAction,
  ExerciseSheet,
  type ExerciseSheetRef,
} from './components/ExerciseSheet';
import { FocusView, logged, nextText } from './components/FocusView';
import { RestBar } from './components/RestBar';
import { SetSheet } from './components/SetSheet';
import type { SetNumbers } from './components/SetFigures';
import { WorkoutTrack } from './components/WorkoutTrack';
import {
  addWarmups,
  closeEdit,
  discardWorkout,
  duplicateSet,
  finishWorkout,
  moveWorkoutExercise,
  setCompleted,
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
import { clock, elapsedSec, useNow } from './useNow';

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

/** Switches between one exercise at a time and the whole list; the choice is remembered. */
function ViewToggle({ view, onPress }: { view: 'focus' | 'list'; onPress: () => void }) {
  const { c } = useTheme();
  const Glyph = view === 'focus' ? ListBullets : Cards;
  return (
    <PressableScale
      haptic
      accessibilityLabel={view === 'focus' ? strings.workout.showList : strings.workout.showFocus}
      onPress={onPress}
      style={[styles.icon, { backgroundColor: c.tile }]}
    >
      <Glyph size={22} weight="bold" color={c.ink} />
    </PressableScale>
  );
}

/**
 * The live workout (spec §7.2.1 C), one exercise at a time or as a list. Every tap writes to the DB,
 * so a killed app resumes here.
 * With an `id` of a finished workout it is the editor of that past session instead: no clock or
 * rest timer, and leaving it tidies the session (unticked sets go, records are re-judged).
 */
export function WorkoutScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { settings, loaded: settingsLoaded } = useSettings();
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

  const more = useRef<ExerciseSheetRef>(null);
  const ids = useMemo(() => exercises.map((e) => e.exerciseId), [exercises]);
  const previous = usePreviousSets(ids, workout?.startedAt ?? 0);
  const gymPlates = usePlates();
  const plates = gymPlates.length ? gymPlates : defaultPlates();
  const sheet = useRef<SheetRef>(null);
  const [editing, setEditing] = useState<{ weId: string; setId: string } | null>(null);
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const [notes, setNotes] = useState<string | null>(null);
  const [noting, setNoting] = useState(false);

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
  const firstLift = exercises.find(
    (e) => e.exercise.equipment === 'barbell' && e.exercise.type === 'weight_reps',
  );
  const warmUpId = firstLift?.sets.some((s) => s.setType === 'warmup') ? undefined : firstLift?.id;

  // where the workout is: the exercise on show in focus view, or the last one ticked in the list
  const [atId, setAtId] = useState<string | undefined>(undefined);

  const setTimer = settings.setTimer;
  const lastTicked = useRef<string | null>(null);
  const onTick = useCallback(
    (s: SetRow): boolean => {
      const r = attempt(() => {
        // logging a set while its stopwatch runs keeps the time instead of leaving the watch running
        if (!s.completed && setTimer?.setId === s.id) {
          updateSet(s.id, { durationSec: elapsedSec(setTimer.startedAt) });
          setSetting('setTimer', null);
        }
        return setCompleted(s.id, !s.completed);
      });
      if (!r) return false;
      setAtId(s.workoutExerciseId);
      if (!s.completed) {
        haptics.thud();
        lastTicked.current = s.id;
        if (!pastEdit && r.restSec) void startRest(r.restSec);
      } else if (lastTicked.current === s.id) {
        // a slip taken back: its rest goes too
        lastTicked.current = null;
        if (!pastEdit) void stopRest();
      }
      return true;
    },
    [pastEdit, setTimer],
  );

  const onEdit = useCallback((s: SetRow) => {
    setEditing({ weId: s.workoutExerciseId, setId: s.id });
    sheet.current?.present();
  }, []);

  const onNumbers = useCallback(
    (s: SetRow, numbers: SetNumbers) => done(() => updateSet(s.id, numbers)),
    [],
  );

  const onCycleType = useCallback(
    (s: SetRow) => attempt(() => updateSet(s.id, { setType: NEXT_TYPE[s.setType] })),
    [],
  );
  const onAddSet = useCallback((weId: string) => attempt(() => duplicateSet(weId)), []);
  const onMore = useCallback(
    (weId: string, page?: 'note') => more.current?.present(weId, page),
    [],
  );

  const removeSet = (setId: string) => {
    sheet.current?.dismiss();
    if (!done(() => setSetDeleted(setId, true))) return;
    setUndo(
      undoState(strings.workout.setRemoved, () => attempt(() => setSetDeleted(setId, false))),
    );
  };

  function onAction(item: WorkoutExerciseView, action: ExerciseAction) {
    switch (action) {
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
  }

  const addExercise = () =>
    workout && router.push({ pathname: '/train/library', params: { mode: 'add', id: workout.id } });

  function finish() {
    if (!workout) return;
    const saved = attempt(() => finishWorkout(workout.id, settings.trainPlan.overrides));
    if (saved === undefined) return;
    void stopRest();
    // nothing ticked: the workout was discarded, there is no summary to show
    if (!saved) return router.back();
    router.replace({ pathname: '/train/summary', params: { id: workout.id } });
  }

  function discard() {
    if (!workout) return;
    if (!done(() => discardWorkout(workout.id))) return;
    void stopRest();
    router.back();
  }

  const confirmFinish = () => {
    const open = exercises.flatMap((e) => e.sets).filter((s) => !s.completed).length;
    Alert.alert(strings.workout.finishTitle, open ? strings.workout.leftOut(open) : undefined, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.workout.finish, onPress: finish },
    ]);
  };
  const confirmDiscard = () =>
    Alert.alert(strings.workout.discardTitle, strings.workout.discardBody, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.workout.discard, style: 'destructive', onPress: discard },
    ]);

  function switchView(to: 'focus' | 'list') {
    if (!done(() => setSetting('workoutView', to))) return;
    // coming from the list: open on the next set to do, not on the exercise just finished
    if (to === 'focus') setAtId((id) => nextSet(exercises, id)?.exerciseId ?? id);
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

  // nothing until the setting and the workout are read, or the other view would flash by; an empty
  // workout and a past one always use the list
  const ready = settingsLoaded && loaded && !!workout;
  const view = !ready ? null : pastEdit || !exercises.length ? 'list' : settings.workoutView;
  const progress = pastEdit ? null : logged(exercises);
  const resting = !pastEdit && !!settings.restTimer;
  const restBar = pastEdit ? null : (
    <RestBar
      timer={settings.restTimer}
      next={nextText(exercises, atId)}
      style={view === 'list' && [styles.listRest, { marginBottom: insets.bottom + space.xs }]}
    />
  );
  const undoBar = <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />;

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      {view && workout && !pastEdit ? (
        <View style={styles.liveHeader}>
          <PressableScale
            accessibilityLabel={strings.a11y.back}
            onPress={() => router.back()}
            style={styles.back}
          >
            <CaretLeft size={24} weight="bold" color={c.ink} />
          </PressableScale>
          <SessionClock startedAt={workout.startedAt} />
          <WorkoutTrack exercises={exercises} />
          {exercises.length ? (
            <ViewToggle
              view={view}
              onPress={() => switchView(view === 'focus' ? 'list' : 'focus')}
            />
          ) : null}
        </View>
      ) : null}
      {view === 'focus' && workout ? (
        <FocusView
          exercises={exercises}
          viewId={atId}
          onView={setAtId}
          previous={previous}
          onTick={onTick}
          onEdit={onEdit}
          onChange={onNumbers}
          plates={plates}
          onAddSet={onAddSet}
          timer={settings.setTimer}
          onFinish={finish}
          onConfirmFinish={confirmFinish}
          rest={restBar}
          undoBar={undoBar}
        />
      ) : null}
      {view === 'list' ? (
        <>
          <View style={styles.fill}>
            <FlatList
              data={exercises}
              keyExtractor={(e) => e.id}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={4}
              contentContainerStyle={[
                styles.list,
                { paddingBottom: (resting ? 0 : insets.bottom) + space.lg },
              ]}
              renderItem={({ item }) => (
                <ExerciseCard
                  item={item}
                  previous={previous.get(item.exerciseId) ?? NO_SETS}
                  onTick={onTick}
                  onEdit={onEdit}
                  onCycleType={onCycleType}
                  onAddSet={onAddSet}
                  onMore={onMore}
                  timer={settings.setTimer}
                />
              )}
              ListHeaderComponent={
                pastEdit ? (
                  <View style={styles.header}>
                    <BackHeader title={strings.workout.editTitle(dayLabel(workout.day, today))} />
                    <View style={styles.row}>
                      <Text variant="body" color="ink2" style={styles.fill}>
                        {strings.workout.editNote}
                      </Text>
                      <Button
                        label={strings.workout.save}
                        tone="sessionTile"
                        onTone="onSession"
                        onPress={() => router.back()}
                        style={styles.save}
                      />
                    </View>
                  </View>
                ) : undefined
              }
              ListEmptyComponent={
                // `workout` too: while the running one is looked up, an empty id counts as loaded
                loaded && workout ? (
                  <EmptyState note={strings.workout.empty} onPress={addExercise} />
                ) : undefined
              }
              ListFooterComponent={
                workout ? (
                  <View style={styles.footer}>
                    {/* an empty workout offers it above, in words */}
                    {exercises.length ? (
                      <Button
                        label={strings.workout.addExercise}
                        tone="tile"
                        onTone="ink"
                        onPress={addExercise}
                      />
                    ) : null}
                    {progress === 'all' ? (
                      <HoldButton
                        label={strings.workout.holdFinish}
                        holdingLabel={strings.workout.holding}
                        onHold={finish}
                        onAccessiblePress={confirmFinish}
                      />
                    ) : null}
                    {noting || workout.notes ? (
                      <Field
                        label={strings.workout.workoutNote}
                        value={notes ?? workout.notes ?? ''}
                        maxLength={500}
                        multiline
                        autoFocus={noting}
                        onChangeText={(text) => {
                          setNotes(text);
                          // or clearing the text would close the field it is typed in
                          setNoting(true);
                          attempt(() => setWorkoutMeta(workout.id, { notes: text }));
                        }}
                      />
                    ) : null}
                    <HairlineList>
                      {noting || workout.notes ? null : (
                        <Row title={strings.workout.workoutNote} onPress={() => setNoting(true)} />
                      )}
                      {progress === 'some' ? (
                        <Row title={strings.workout.finishEarly} onPress={confirmFinish} />
                      ) : null}
                      {pastEdit ? null : (
                        <Row title={strings.workout.discard} onPress={confirmDiscard} />
                      )}
                    </HairlineList>
                  </View>
                ) : undefined
              }
            />
            {undoBar}
          </View>
          {restBar}
        </>
      ) : null}
      <ExerciseSheet ref={more} exercises={exercises} warmUpId={warmUpId} onAction={onAction} />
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
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: bento.side },
  list: { paddingHorizontal: bento.side, gap: bento.gap },
  header: { gap: space.xs, marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  save: { minWidth: 140 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  liveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: bento.side,
    paddingBottom: space.xs,
  },
  back: { width: 44, height: 48, justifyContent: 'center' },
  listRest: { marginHorizontal: bento.side, marginTop: bento.gap },
  footer: { gap: space.md, marginTop: space.md },
});
