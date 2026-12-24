import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { ArrowDown, ArrowUp } from 'phosphor-react-native';
import { type Ref, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { parseQuickLog, quickSets } from '@/domain/quicklog';
import { attempt } from '@/features/fuel/attempt';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { HairlineList, Row } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import { quickLog, setExerciseNote, type WorkoutExerciseView } from '../repo';

const w = strings.workout;

export type ExerciseAction = 'replace' | 'up' | 'down' | 'remove' | 'warmups';
type Page = 'menu' | 'quick' | 'note';
export type ExerciseSheetRef = { present: (weId: string, page?: Page) => void };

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
    <View style={styles.form}>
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

function NoteForm({ item, onDone }: { item: WorkoutExerciseView; onDone: () => void }) {
  const [note, setNote] = useState(item.note ?? '');
  return (
    <View style={styles.form}>
      <Field
        label={item.exercise.name}
        placeholder={w.notePlaceholder}
        input={BottomSheetTextInput}
        value={note}
        autoFocus
        maxLength={200}
        // saved as it is typed: the sheet can be swept away at any moment
        onChangeText={(text) => {
          setNote(text);
          attempt(() => setExerciseNote(item.id, text));
        }}
      />
      <Button label={w.done} onPress={onDone} />
    </View>
  );
}

type MenuProps = {
  item: WorkoutExerciseView;
  /** its place in the workout, from 0 */
  at: number;
  total: number;
  canWarmUp: boolean;
  onPage: (page: Page) => void;
  onAction: (action: ExerciseAction) => void;
};

function Menu({ item, at, total, canWarmUp, onPage, onAction }: MenuProps) {
  const { c } = useTheme();
  const { name, type } = item.exercise;
  const move = (action: 'up' | 'down', off: boolean) => {
    const Glyph = action === 'up' ? ArrowUp : ArrowDown;
    return (
      <PressableScale
        haptic
        disabled={off}
        accessibilityState={{ disabled: off }}
        accessibilityLabel={`${action === 'up' ? w.moveUp : w.moveDown}, ${name}`}
        onPress={() => onAction(action)}
        style={[styles.move, off && styles.off]}
      >
        <Glyph size={20} weight="bold" color={c.ink} />
      </PressableScale>
    );
  };
  return (
    <HairlineList>
      <View style={styles.place}>
        <Text accessibilityLiveRegion="polite" style={styles.flex}>
          {w.exerciseOf(at + 1, total)}
        </Text>
        {move('up', at === 0)}
        {move('down', at === total - 1)}
      </View>
      <Row title={w.note} subtitle={item.note || undefined} onPress={() => onPage('note')} />
      {type === 'weight_reps' || type === 'bodyweight_reps' ? (
        <Row title={w.quick} onPress={() => onPage('quick')} />
      ) : null}
      {canWarmUp ? <Row title={w.warmups} onPress={() => onAction('warmups')} /> : null}
      <Row title={w.replace} onPress={() => onAction('replace')} />
      <Row title={w.remove} onPress={() => onAction('remove')} />
    </HairlineList>
  );
}

type Props = {
  ref?: Ref<ExerciseSheetRef>;
  exercises: readonly WorkoutExerciseView[];
  /** the first barbell lift, until it has warm-ups */
  warmUpId: string | undefined;
  onAction: (item: WorkoutExerciseView, action: ExerciseAction) => void;
};

/** Everything about one exercise of the workout that isn't a set: behind the "more" of its card. */
export function ExerciseSheet({ ref, exercises, warmUpId, onAction }: Props) {
  const sheet = useRef<SheetRef>(null);
  const [{ id, page }, setAt] = useState<{ id: string | null; page: Page }>({
    id: null,
    page: 'menu',
  });
  useImperativeHandle(ref, () => ({
    present: (weId, to = 'menu') => {
      setAt({ id: weId, page: to });
      sheet.current?.present();
    },
  }));
  const close = () => sheet.current?.dismiss();

  // looked up on every render: it moves in the list while the sheet is open
  const now = exercises.findIndex((e) => e.id === id);
  const [last, setLast] = useState({ item: exercises[now], at: now });
  if (now >= 0 && (last.item !== exercises[now] || last.at !== now))
    setLast({ item: exercises[now], at: now });
  // one just removed stays in the sheet while that slides away
  const { item, at } = last;

  const title =
    page === 'quick'
      ? strings.quickLog.title
      : page === 'note'
        ? `${w.note}.`
        : (item?.exercise.name ?? '');
  return (
    <Sheet ref={sheet} title={title}>
      {!item ? null : page === 'quick' ? (
        <QuickLogForm key={item.id} item={item} onDone={close} />
      ) : page === 'note' ? (
        <NoteForm key={item.id} item={item} onDone={close} />
      ) : (
        <Menu
          item={item}
          at={at}
          total={exercises.length}
          canWarmUp={item.id === warmUpId}
          onPage={(to) => setAt({ id, page: to })}
          onAction={(action) => {
            // moving often takes more than one step: the sheet stays for it
            if (action !== 'up' && action !== 'down') close();
            onAction(item, action);
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  place: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  move: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
});
