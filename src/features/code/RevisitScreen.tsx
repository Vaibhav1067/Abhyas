import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { nextRevisit } from '@/domain/code';
import { attempt } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Chip } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { logTitle } from './format';
import { restoreRevisit, type RevisitItem, reviewProblem, useRevisits } from './repo';

const r = strings.revisit;

/** The spaced-repetition queue: due ones first with Nailed it / Struggled, then what's coming. */
export function RevisitScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { items, loaded } = useRevisits();
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  function review(item: RevisitItem, result: 'nailed' | 'struggled') {
    const before = attempt(() => reviewProblem(item.problemId, result, today));
    if (!before) return;
    if (result === 'nailed') haptics.success();
    else haptics.selection();
    setUndo(
      undoState(result === 'nailed' ? r.doneNailed : r.doneStruggled, () =>
        attempt(() => restoreRevisit(before)),
      ),
    );
  }

  const due = items.filter((i) => i.dueDay <= today);
  const later = items.filter((i) => i.dueDay > today);
  type Item = RevisitItem | { header: string };
  const data: Item[] = [
    ...(due.length ? [{ header: r.due }, ...due] : []),
    ...(later.length ? [{ header: r.later }, ...later] : []),
  ];

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={data}
        keyExtractor={(i) => ('header' in i ? i.header : i.id)}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={r.title} />
            <Text variant="caption" color="ink2">
              {r.note}
            </Text>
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
              <Row
                title={logTitle(item)}
                subtitle={`${strings.code.difficulties[item.difficulty]} · ${
                  item.dueDay <= today
                    ? r.next(nextRevisit(item.intervalDays, 'nailed', today)?.intervalDays)
                    : r.dueOn(dayLabel(item.dueDay, today))
                }`}
                onPress={() =>
                  router.push({ pathname: '/code/log', params: { problemId: item.problemId } })
                }
              />
              {item.dueDay <= today ? (
                <View style={styles.actions}>
                  <Chip
                    role="button"
                    label={r.nailed}
                    accessibilityLabel={`${r.nailed}, ${logTitle(item)}`}
                    selected
                    onPress={() => review(item, 'nailed')}
                    style={styles.flex}
                  />
                  <Chip
                    role="button"
                    label={r.struggled}
                    accessibilityLabel={`${r.struggled}, ${logTitle(item)}`}
                    selected={false}
                    onPress={() => review(item, 'struggled')}
                    style={styles.flex}
                  />
                </View>
              ) : null}
            </View>
          )
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState note={r.empty} onPress={() => router.push('/code/log')} />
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
  top: { gap: space.xs, marginBottom: space.sm },
  header: { marginTop: space.md, marginBottom: space.xs },
  actions: { flexDirection: 'row', gap: space.xs, paddingBottom: space.sm },
  flex: { flex: 1 },
});
