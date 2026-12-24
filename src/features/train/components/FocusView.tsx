import {
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  Check,
  type Icon,
} from 'phosphor-react-native';
import { type ReactNode, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatSet, previousFor } from '@/domain/lifting';
import { nextSet } from '@/domain/workoutFlow';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { HoldButton } from '@/ui/HoldButton';
import { PressableScale } from '@/ui/PressableScale';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';

import type { SetRow, WorkoutExerciseView } from '../repo';
import { type SetNumbers, SetFigures, spokenNumbers } from './SetFigures';

const w = strings.workout;

const isTimed = (type: string) => type === 'duration' || type === 'distance_duration';

/** The sets of the same kind (warm-ups, or everything else) and this one's place among them. */
function placeOf(sets: readonly SetRow[], set: SetRow) {
  const warm = set.setType === 'warmup';
  const kind = sets.filter((s) => (s.setType === 'warmup') === warm);
  return { warm, index: kind.indexOf(set), total: kind.length };
}

/** "60 × 8", "8 reps" before a weight is set, "" with no numbers yet. */
function planned(set: SetRow, type: string): string {
  if (isTimed(type)) return set.durationSec != null ? formatSet(set, type) : '';
  if (set.reps == null) return '';
  return type === 'weight_reps' && set.weightKg == null
    ? w.spokenReps(set.reps)
    : formatSet(set, type);
}

/** The rest tile's line: "Next: Bench press · set 3 · 60 × 8". */
export function nextText(exercises: readonly WorkoutExerciseView[], after?: string): string | null {
  const next = nextSet(exercises, after);
  const item = exercises.find((e) => e.id === next?.exerciseId);
  const set = item?.sets.find((s) => s.id === next?.setId);
  if (!item || !set) return null;
  const { warm, index } = placeOf(item.sets, set);
  const name = warm ? w.setTypeNames.warmup.toLowerCase() : w.setNumber(String(index + 1));
  return w.nextUp(
    item.exercise.name,
    [name, planned(set, item.exercise.type)].filter(Boolean).join(' · '),
  );
}

/** How much of the workout is ticked. */
export function logged(exercises: readonly WorkoutExerciseView[]): 'nothing' | 'some' | 'all' {
  const all = exercises.flatMap((e) => e.sets);
  if (!all.some((s) => s.completed)) return 'nothing';
  return all.every((s) => s.completed) ? 'all' : 'some';
}

type Props = {
  /** at least one */
  exercises: WorkoutExerciseView[];
  /** the workout-exercise on show; unknown or gone = the next open set's */
  viewId: string | undefined;
  onView: (weId: string) => void;
  previous: Map<string, SetRow[]>;
  /** ticks or unticks; false when the write failed */
  onTick: (set: SetRow) => boolean;
  onEdit: (set: SetRow) => void;
  /** a number dragged on its ruler; false when the write failed */
  onChange: (set: SetRow, numbers: SetNumbers) => boolean;
  /** the gym's plates, for the bar */
  plates: { kg: number; count: number }[];
  onAddSet: (weId: string) => void;
  /** the running set stopwatch, if any */
  timer: { setId: string; startedAt: number } | null;
  onFinish: () => void;
  /** asks first: for finishing early, and for screen readers, whose double-tap can't hold a button */
  onConfirmFinish: () => void;
  /** the rest tile, between the exercise and the action so it never covers either */
  rest?: ReactNode;
  /** the undo bar, over the exercise and clear of the action */
  undoBar?: ReactNode;
};

/** A second tap this soon is a slip: it would log a set of the exercise that just slid in. */
const DOUBLE_TAP_MS = 500;

/** The live workout one exercise at a time: what to lift now, and one big button to log it. */
export function FocusView({
  exercises,
  viewId,
  onView,
  previous,
  onTick,
  onEdit,
  onChange,
  plates,
  onAddSet,
  timer,
  onFinish,
  onConfirmFinish,
  rest,
  undoBar,
}: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [lastId, setLastId] = useState<string | null>(null);
  const loggedAt = useRef(0);

  const upNext = nextSet(exercises, viewId);
  const item =
    exercises.find((e) => e.id === viewId) ??
    exercises.find((e) => e.id === upNext?.exerciseId) ??
    exercises[0];
  if (!item) return null;

  const at = exercises.indexOf(item);
  const type = item.exercise.type;
  const set = item.sets.find((s) => !s.completed);
  const progress = logged(exercises);
  const allLogged = progress === 'all';

  // the set just logged, wherever it was: shown until the next one, so a slip can be undone and a
  // new best has a place to land after the view has moved on
  const lastItem = exercises.find((e) => e.sets.some((s) => s.id === lastId && s.completed));
  const last = lastItem?.sets.find((s) => s.id === lastId);

  function log(s: SetRow) {
    if (Date.now() - loggedAt.current < DOUBLE_TAP_MS) return;
    if (!onTick(s)) return;
    loggedAt.current = Date.now();
    setLastId(s.id);
    // the live query answers a moment later: work out the next set as if it already had
    const after = exercises.map((e) => ({
      ...e,
      sets: e.sets.map((x) => (x.id === s.id ? { ...x, completed: true } : x)),
    }));
    onView(nextSet(after, item.id)?.exerciseId ?? item.id);
  }

  function unlog(s: SetRow) {
    if (!onTick(s)) return;
    setLastId(null);
    onView(s.workoutExerciseId);
  }

  const place = set ? placeOf(item.sets, set) : null;
  const setLine =
    set && place
      ? [
          (place.warm ? w.warmupOf : w.setOf)(place.index + 1, place.total),
          set.setType === 'drop' || set.setType === 'failure' ? w.setTypeNames[set.setType] : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : '';
  const before = previous.get(item.exerciseId) ?? [];
  const prev = set && place ? previousFor(before, set.setType, place.index) : null;
  const since = set && timer?.setId === set.id ? timer.startedAt : null;

  const about = [
    item.supersetGroup !== null && strings.dayTemplate.supersetLabel(item.supersetGroup),
    item.repMin !== null && strings.dayTemplate.repRange(item.repMin, item.repMax),
  ]
    .filter(Boolean)
    .join(' · ');

  const step = (label: string, Glyph: Icon, to: WorkoutExerciseView | undefined) => (
    <PressableScale
      haptic
      disabled={!to}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !to }}
      onPress={() => to && onView(to.id)}
      style={[styles.step, { backgroundColor: c.tile }, !to && styles.off]}
    >
      <Glyph size={24} weight="bold" color={c.ink} />
    </PressableScale>
  );

  return (
    <View style={styles.flex}>
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content}>
          <Animated.View
            key={item.id}
            entering={FadeInDown.duration(220)}
            style={[styles.tile, { backgroundColor: c.sessionTile }]}
          >
            <Text variant="title" color="onSession" numberOfLines={3} accessibilityRole="header">
              {item.exercise.name}
            </Text>
            {about ? (
              <Text variant="caption" color="onSession2">
                {about}
              </Text>
            ) : null}
            {item.note ? (
              <Text variant="caption" color="onSession2" numberOfLines={2}>
                {item.note}
              </Text>
            ) : null}

            <View style={styles.now}>
              {set ? (
                <>
                  <SetFigures
                    set={set}
                    exercise={item.exercise}
                    plates={plates}
                    since={since}
                    editLabel={w.editSet(
                      [setLine, spokenNumbers(set, item.exercise)].filter(Boolean).join(', '),
                    )}
                    onEdit={() => onEdit(set)}
                    onChange={(numbers) => onChange(set, numbers)}
                  />
                  {prev || !before.length ? (
                    <Text variant="body" color="onSession2" tabular>
                      {prev ? w.lastTime(formatSet(prev, type)) : w.firstTime}
                    </Text>
                  ) : null}
                </>
              ) : item.sets.length === 0 ? (
                <Button
                  label={w.addSet}
                  tone="cta"
                  onTone="onCta"
                  onPress={() => onAddSet(item.id)}
                />
              ) : (
                <>
                  <Text variant="title" color="onSession" accessibilityLiveRegion="polite">
                    {allLogged ? w.allLogged : w.exerciseDone}
                  </Text>
                  {allLogged ? (
                    <Text variant="body" color="onSession2">
                      {w.allLoggedNote}
                    </Text>
                  ) : null}
                </>
              )}
            </View>

            {setLine ? (
              <Text variant="verb" color="onSession" accessibilityLiveRegion="polite">
                {setLine}
              </Text>
            ) : null}
            {item.sets.length > 0 ? (
              <View
                accessible
                accessibilityLabel={w.setProgress(
                  item.sets.filter((s) => s.completed).length,
                  item.sets.length,
                )}
                style={styles.segments}
              >
                {item.sets.map((s) => (
                  <View
                    key={s.id}
                    style={[
                      styles.segment,
                      { borderColor: c.onSession },
                      s.completed && { backgroundColor: c.onSession },
                      s === set && styles.current,
                    ]}
                  />
                ))}
              </View>
            ) : null}
          </Animated.View>

          {last && lastItem ? (
            <View style={[styles.last, { backgroundColor: c.tile }]}>
              <Check size={18} weight="bold" color={c.ink2} />
              <Text variant="caption" color="ink2" tabular numberOfLines={2} style={styles.flex}>
                {[lastItem.exercise.name, planned(last, lastItem.exercise.type)]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {last.isPrWeight || last.isPrE1rm || last.isPrReps ? (
                <Sticker
                  key={last.id}
                  label={strings.stickers.newBest}
                  feel="record"
                  tilt={-6}
                  delay={150}
                />
              ) : null}
              <PressableScale
                haptic
                accessibilityLabel={w.untick(
                  [lastItem.exercise.name, planned(last, lastItem.exercise.type)]
                    .filter(Boolean)
                    .join(', '),
                )}
                onPress={() => unlog(last)}
                style={styles.undo}
              >
                <ArrowCounterClockwise size={20} weight="bold" color={c.ink} />
              </PressableScale>
            </View>
          ) : null}

          {progress === 'some' ? (
            // quiet, and asks first: the big button is for the last set
            <PressableScale
              accessibilityLabel={w.finishEarly}
              onPress={onConfirmFinish}
              style={styles.early}
            >
              <Text color="ink2">{w.finishEarly}</Text>
            </PressableScale>
          ) : null}
        </ScrollView>
        {undoBar}
      </View>

      <View style={[styles.dock, { paddingBottom: insets.bottom + space.xs }]}>
        {rest}
        <View style={styles.actions}>
          {step(w.prevExercise, CaretLeft, exercises[at - 1])}
          {set ? (
            <Button
              label={w.logSet}
              tone="cta"
              onTone="onCta"
              onPress={() => log(set)}
              style={styles.main}
            />
          ) : allLogged ? (
            <HoldButton
              label={w.holdFinish}
              holdingLabel={w.holding}
              onHold={onFinish}
              onAccessiblePress={onConfirmFinish}
              style={styles.main}
            />
          ) : (
            <Button
              label={w.nextExercise}
              tone="cta"
              onTone="onCta"
              disabled={!upNext}
              onPress={() => upNext && onView(upNext.exerciseId)}
              style={styles.main}
            />
          )}
          {step(w.nextExercise, CaretRight, exercises[at + 1])}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: bento.side,
    paddingBottom: space.xs,
    gap: bento.gap,
  },
  tile: {
    flexGrow: 1,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: space.md,
    gap: space.xxs,
  },
  now: { flexGrow: 1, justifyContent: 'center', gap: space.xs, paddingVertical: space.sm },
  segments: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, minHeight: 14 },
  segment: { flex: 1, height: 8, borderRadius: 4, borderWidth: 2 },
  current: { height: 14, borderRadius: 7 },
  last: {
    minHeight: 52,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingLeft: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  undo: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  early: {
    minHeight: 44,
    paddingHorizontal: space.md,
    alignSelf: 'center',
    justifyContent: 'center',
  },
  dock: { paddingHorizontal: bento.side, gap: bento.gap },
  actions: { flexDirection: 'row', gap: bento.gap },
  step: {
    width: 56,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.25 },
  main: { flex: 1, minHeight: 72 },
});
