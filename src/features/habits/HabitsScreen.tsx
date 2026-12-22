import { router } from 'expo-router';
import { Archive } from 'phosphor-react-native';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { habitStats } from '@/domain/habits';
import { attempt, done } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import type { DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { HabitIcon } from './components/HabitIcon';
import { Suggestions } from './components/Suggestions';
import { scheduleText, streakText } from './format';
import { type HabitRow, setHabitArchived, useHabits } from './repo';

const s = strings.habits;
const add = () => router.push('/plan/habit-form');

function HabitItem({
  habit,
  today,
  freezes,
  onArchive,
}: {
  habit: HabitRow;
  today: DayKey;
  freezes: number;
  onArchive: () => void;
}) {
  const streak = habit.archived ? '' : streakText(habit, habitStats(habit, today, freezes).current);
  return (
    <View style={styles.item}>
      <View style={styles.flex}>
        <Row
          title={habit.name}
          subtitle={[habit.isHabitOfWeek && !habit.archived && s.ofTheWeek, scheduleText(habit)]
            .filter(Boolean)
            .join(' · ')}
          leading={<HabitIcon icon={habit.icon} tone={habit.tone} />}
          trailing={streak || undefined}
          onPress={() => router.push({ pathname: '/plan/habit', params: { id: habit.id } })}
          actions={
            habit.archived ? undefined : [{ icon: Archive, label: s.archive, onPress: onArchive }]
          }
        />
      </View>
      {habit.archived ? (
        <Chip
          role="button"
          label={s.restore}
          accessibilityLabel={s.restoreNamed(habit.name)}
          selected={false}
          onPress={() => done(() => setHabitArchived(habit.id, false))}
        />
      ) : null}
    </View>
  );
}

/** Every habit, then the archived ones with Restore, then suggestions. */
export function HabitsScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { habits, loaded } = useHabits();
  const { habitFreezes } = useSettings().settings;
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  function archive(h: HabitRow) {
    if (!done(() => setHabitArchived(h.id, true))) return;
    setUndo(
      undoState(s.archivedMessage(h.name), () => attempt(() => setHabitArchived(h.id, false))),
    );
  }

  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  type Item = HabitRow | { header: string };
  const data: Item[] = [
    ...(active.length ? [{ header: s.active }, ...active] : []),
    ...(archived.length ? [{ header: s.archived }, ...archived] : []),
  ];

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={data}
        keyExtractor={(i) => ('header' in i ? i.header : i.id)}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={s.title} />
            {loaded && !active.length ? (
              <EmptyState note={s.empty} onPress={add} />
            ) : (
              <Button label={s.add} tone="habitTile" onTone="onTile" onPress={add} />
            )}
          </View>
        }
        renderItem={({ item }) =>
          'header' in item ? (
            <Text variant="label" color="ink2" style={styles.header} accessibilityRole="header">
              {item.header}
            </Text>
          ) : (
            <View>
              <Separator />
              <HabitItem
                habit={item}
                today={today}
                freezes={habitFreezes}
                onArchive={() => archive(item)}
              />
            </View>
          )
        }
        ListFooterComponent={loaded ? <Suggestions habits={habits} /> : undefined}
      />
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: space.xs },
  header: { marginTop: space.md, marginBottom: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
