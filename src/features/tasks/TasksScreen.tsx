import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryView, doneView, todayView, upcomingView } from '@/domain/tasks';
import { BackHeader } from '@/features/settings/components/Section';
import { useNow } from '@/features/train/useNow';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Separator } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { UndoBar } from '@/ui/UndoBar';
import { dayKey } from '@/utils/dates';

import { TaskLine } from './components/TaskLine';
import { taskDayLabel } from './format';
import { type CategoryRow, type TaskRow, useCategories, useTasks } from './repo';
import { useTaskActions } from './useTaskActions';

const s = strings.tasks;
const VIEWS = ['today', 'upcoming', 'category', 'done'] as const;
type TaskView = (typeof VIEWS)[number];

type TaskSection = { key: string; title: string | null; showDay: boolean; data: TaskRow[] };

function sectionsFor(
  view: TaskView,
  tasks: TaskRow[],
  categories: CategoryRow[],
  now: number,
): TaskSection[] {
  const today = dayKey(now);
  switch (view) {
    case 'today': {
      const v = todayView(tasks, now);
      return [
        { key: 'overdue', title: s.overdue, showDay: true, data: v.overdue },
        { key: 'today', title: s.dueToday, showDay: false, data: v.today },
      ].filter((g) => g.data.length > 0);
    }
    case 'upcoming':
      return upcomingView(tasks, now).map((g) => ({
        key: g.day ?? 'none',
        title: g.day ? taskDayLabel(g.day, today) : s.noDate,
        showDay: false,
        data: g.tasks,
      }));
    case 'category':
      return categoryView(tasks, categories).map((g) => ({
        key: g.category?.id ?? 'none',
        title: g.category?.name ?? s.noCategory,
        showDay: true,
        data: g.tasks,
      }));
    case 'done': {
      const data = doneView(tasks);
      return data.length ? [{ key: 'done', title: null, showDay: true, data }] : [];
    }
  }
}

/** Every task, in four views (virtualised). Tick, tap to edit, swipe to delete. */
export function TasksScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(30_000);
  const [view, setView] = useState<TaskView>('today');
  const { tasks, loaded: tasksLoaded } = useTasks();
  const { categories, loaded: categoriesLoaded } = useCategories();
  const { undo, clearUndo, onTick, onDelete } = useTaskActions();

  const sections = useMemo(
    () => sectionsFor(view, tasks, categories, now),
    [view, tasks, categories, now],
  );
  // a task added from Today is for today, or it would not show up where it was added
  const add = () =>
    router.push({ pathname: '/plan/task', params: view === 'today' ? { day: dayKey() } : {} });

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <SectionList
        sections={sections}
        keyExtractor={(t) => t.id}
        initialNumToRender={20}
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={s.title} />
            <View accessibilityRole="radiogroup" accessibilityLabel={s.view}>
              <ChipRow>
                {VIEWS.map((v) => (
                  <Chip
                    key={v}
                    role="radio"
                    label={s.views[v]}
                    selected={v === view}
                    onPress={() => setView(v)}
                  />
                ))}
              </ChipRow>
            </View>
            <Button label={s.add} tone="sessionTile" onTone="onSession" onPress={add} />
            {view === 'category' ? (
              <Button
                label={s.editCategories}
                tone="tile"
                onTone="ink"
                onPress={() => router.push('/plan/categories')}
              />
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) =>
          section.title ? (
            <Text
              variant="label"
              color={section.key === 'overdue' ? 'alertText' : 'ink2'}
              style={styles.section}
              accessibilityRole="header"
            >
              {section.title}
            </Text>
          ) : null
        }
        renderItem={({ item, section }) => (
          <TaskLine
            task={item}
            now={now}
            showDay={section.showDay}
            onTick={onTick}
            onDelete={onDelete}
          />
        )}
        ListEmptyComponent={
          tasksLoaded && categoriesLoaded ? (
            <EmptyState note={s.empty[view]} onPress={view === 'done' ? undefined : add} />
          ) : undefined
        }
      />
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: space.sm, marginBottom: space.sm },
  section: { marginTop: space.md, marginBottom: space.xxs },
});
