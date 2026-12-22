import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, X } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  EXAM_CATEGORY_ID,
  MAX_TASK_TITLE,
  normalizeLink,
  PRIORITIES,
  type SubtaskInput,
  type TaskInput,
  taskProblem,
} from '@/domain/tasks';
import { attempt, done } from '@/features/fuel/attempt';
import { ToggleLine } from '@/features/settings/components/NotificationsEditor';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow, Segmented } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';
import { newId } from '@/utils/ids';

import { DuePicker } from './components/DuePicker';
import { Tick } from './components/TaskLine';
import {
  type CategoryRow,
  saveTask,
  setSubtaskDone,
  setTasksDeleted,
  type TaskRow,
  useCategories,
  useTask,
} from './repo';

const s = strings.tasks;

type Step = SubtaskInput & { id: string };

/** The checklist. New steps get their id here, so rows keep their identity while typing. */
function Steps({ steps, onChange }: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  const { c } = useTheme();
  const patch = (id: string, p: Partial<Step>) =>
    onChange(steps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return (
    <View style={styles.steps}>
      {steps.map((x, i) => (
        <View key={x.id} style={styles.step}>
          <Tick
            checked={x.done}
            label={s.tick(x.title || s.step(i + 1))}
            onPress={() => {
              // a tick on a saved step counts at once, even if the form is left without saving
              if (done(() => setSubtaskDone(x.id, !x.done))) patch(x.id, { done: !x.done });
            }}
          />
          <View style={styles.flex}>
            <Field
              label={s.step(i + 1)}
              value={x.title}
              maxLength={MAX_TASK_TITLE}
              onChangeText={(title) => patch(x.id, { title })}
            />
          </View>
          <PressableScale
            haptic
            accessibilityLabel={s.removeStep(x.title || s.step(i + 1))}
            onPress={() => onChange(steps.filter((y) => y.id !== x.id))}
            style={styles.remove}
          >
            <X size={20} weight="bold" color={c.ink2} />
          </PressableScale>
        </View>
      ))}
    </View>
  );
}

function Form({
  existing,
  initial,
  categories,
}: {
  existing?: TaskRow;
  initial: Omit<TaskInput, 'subtasks'> & { subtasks: Step[] };
  categories: CategoryRow[];
}) {
  const [v, setV] = useState(initial);
  const [draft, setDraft] = useState('');
  const set = (p: Partial<typeof initial>) => setV((x) => ({ ...x, ...p }));

  // a step typed but not added yet is saved too
  const withDraft = draft.trim()
    ? [...v.subtasks, { id: newId(), title: draft, done: false }]
    : v.subtasks;
  const input: TaskInput = { ...v, subtasks: withDraft };
  const problem = taskProblem(input);
  const error = (p: typeof problem) => (p && problem === p ? s.problems[p] : undefined);
  const link = normalizeLink(v.link);
  const today = useToday();

  // a second tap while the screen closes must not save twice
  const saved = useRef(false);
  function addStep() {
    if (!draft.trim()) return;
    set({ subtasks: withDraft });
    setDraft('');
  }

  function save() {
    if (problem || saved.current) return;
    if (attempt(() => saveTask(input, existing?.id))) {
      saved.current = true;
      haptics.success();
      router.back();
    }
  }

  function remove() {
    if (!existing) return;
    Alert.alert(s.remove, existing.title, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: s.delete,
        style: 'destructive',
        onPress: () => done(() => setTasksDeleted([existing.id], true)) && router.back(),
      },
    ]);
  }

  const saveButton = (
    <Button
      label={s.save}
      tone="sessionTile"
      onTone="onSession"
      disabled={!!problem}
      onPress={save}
    />
  );

  return (
    <View style={styles.wrap}>
      <Field
        label={s.name}
        placeholder={s.namePlaceholder}
        value={v.title}
        maxLength={MAX_TASK_TITLE}
        onChangeText={(title) => set({ title })}
        error={v.title ? error('title') : undefined}
      />
      <Section label={s.category} note={v.categoryId === EXAM_CATEGORY_ID ? s.examHint : undefined}>
        <ChipRow>
          {categories
            // an archived category stays on the tasks that already have it
            .filter((c) => !c.archived || c.id === v.categoryId)
            .map((c) => (
              <Chip
                key={c.id}
                role="radio"
                label={c.name}
                selected={v.categoryId === c.id}
                // tapping the chosen one clears it: a category is optional
                onPress={() => set({ categoryId: v.categoryId === c.id ? null : c.id })}
              />
            ))}
          <Chip
            role="button"
            label={s.editCategories}
            selected={false}
            onPress={() => router.push('/plan/categories')}
          />
        </ChipRow>
      </Section>
      <Section label={s.due}>
        <DuePicker dueDay={v.dueDay} dueTime={v.dueTime} today={today} onChange={set} />
      </Section>
      <ToggleLine
        label={s.deadline}
        note={s.deadlineNote}
        value={v.isDeadline}
        onChange={(isDeadline) => set({ isDeadline })}
      />
      {error('deadline') ? (
        <Text variant="caption" color="alertText" accessibilityLiveRegion="polite">
          {error('deadline')}
        </Text>
      ) : null}
      <Section label={s.priority}>
        <Segmented
          options={PRIORITIES}
          value={v.priority}
          onChange={(priority) => set({ priority })}
          labels={s.priorities}
          accessibilityLabel={s.priority}
        />
      </Section>
      {saveButton}

      <Section label={s.stepsTitle}>
        <Steps steps={v.subtasks} onChange={(subtasks) => set({ subtasks })} />
        <View style={styles.step}>
          <View style={styles.flex}>
            <Field
              label={s.newStep}
              value={draft}
              maxLength={MAX_TASK_TITLE}
              onChangeText={setDraft}
              onSubmitEditing={addStep}
              submitBehavior="submit"
              returnKeyType="done"
            />
          </View>
          <Button
            variant="circle"
            icon={Plus}
            size={44}
            label={s.addStep}
            disabled={!draft.trim()}
            onPress={addStep}
          />
        </View>
      </Section>
      <Field
        label={s.link}
        placeholder={s.linkPlaceholder}
        value={v.link}
        onChangeText={(text) => set({ link: text })}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        error={error('link')}
      />
      {link && problem !== 'link' ? (
        <Button label={s.openLink} tone="tile" onTone="ink" onPress={() => Linking.openURL(link)} />
      ) : null}
      <Field
        label={s.notes}
        value={v.notes}
        multiline
        maxLength={4000}
        onChangeText={(notes) => set({ notes })}
      />
      {saveButton}
      {existing ? (
        <Button label={s.remove} tone="tile" onTone="alertText" onPress={remove} />
      ) : null}
    </View>
  );
}

/** Add a task (`day` = its due day to start from) or edit one (`id`). Details sit below Save. */
export function TaskScreen() {
  const params = useLocalSearchParams<{ id?: string; day?: string }>();
  const { task, loaded } = useTask(params.id);
  const { categories, loaded: categoriesLoaded } = useCategories();
  const waiting = !loaded || !categoriesLoaded || (!!params.id && !task);

  return (
    <Screen>
      <BackHeader title={params.id ? s.editTitle : s.newTitle} />
      {loaded && params.id && !task ? (
        <EmptyState note={s.gone} onPress={() => router.replace('/plan/tasks')} />
      ) : waiting ? null : (
        <Form
          key={task?.id ?? 'new'}
          existing={task}
          categories={categories}
          initial={{
            title: task?.title ?? '',
            notes: task?.notes ?? '',
            categoryId: task?.categoryId ?? null,
            dueDay: task ? task.dueDay : (params.day ?? null),
            dueTime: task?.dueTime ?? null,
            priority: task?.priority ?? 'med',
            isDeadline: task?.isDeadline ?? false,
            link: task?.link ?? '',
            subtasks: (task?.subtasks ?? []).map(({ id, title, done: ticked }) => ({
              id,
              title,
              done: ticked,
            })),
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  flex: { flex: 1 },
  steps: { gap: space.sm },
  // controls line up with the field's box, not its label
  step: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  remove: { width: 44, height: 54, alignItems: 'center', justifyContent: 'center' },
});
