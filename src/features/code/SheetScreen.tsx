import { router } from 'expo-router';
import { CheckCircle } from 'phosphor-react-native';
import { useMemo } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { firstSolved, sheetProgress } from '@/domain/code';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { DotGrid } from '@/ui/DotGrid';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';

import { logTitle } from './format';
import { type SheetRow, useLogs, useSheet } from './repo';

/** Curated sheet mode: the Blind 75 by section, each with a dot progress row; tap one to log it. */
export function SheetScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { items, loaded } = useSheet();
  const { logs } = useLogs();
  const solved = useMemo(() => new Set(firstSolved(logs).keys()), [logs]);
  const sections = useMemo(() => {
    const progress = new Map(sheetProgress(items, solved).map((p) => [p.section, p]));
    const groups = new Map<string, SheetRow[]>();
    for (const it of items)
      groups.set(it.section ?? '', [...(groups.get(it.section ?? '') ?? []), it]);
    return [...groups].map(([title, data]) => ({ title, data, progress: progress.get(title) }));
  }, [items, solved]);
  const done = items.filter((i) => solved.has(i.problemId)).length;

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.id}
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={strings.sheet.title} />
            <Text variant="verb">{strings.sheet.progress(done, items.length)}</Text>
          </View>
        }
        ListEmptyComponent={loaded ? <EmptyState note={strings.sheet.empty} /> : undefined}
        renderSectionHeader={({ section }) => (
          <View
            style={styles.section}
            accessible
            accessibilityRole="header"
            accessibilityLabel={strings.sheet.sectionLabel(
              section.title,
              section.progress?.done ?? 0,
              section.progress?.total ?? 0,
            )}
          >
            <View style={styles.sectionTop}>
              <Text variant="label" color="ink2">
                {section.title}
              </Text>
              <Text variant="label" color="ink2" tabular>
                {strings.sheet.progress(section.progress?.done ?? 0, section.progress?.total ?? 0)}
              </Text>
            </View>
            <DotGrid
              total={section.progress?.total ?? 0}
              lit={section.progress?.done ?? 0}
              columns={14}
              size={10}
              gap={4}
              litColor="ink"
            />
          </View>
        )}
        renderItem={({ item }) => {
          const isDone = solved.has(item.problemId);
          return (
            <Row
              title={logTitle(item)}
              subtitle={[
                strings.code.difficulties[item.difficulty],
                isDone ? strings.sheet.solved : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={isDone ? <CheckCircle size={22} weight="bold" color={c.ink} /> : undefined}
              onPress={() =>
                router.push({ pathname: '/code/log', params: { problemId: item.problemId } })
              }
            />
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: space.xs },
  section: { gap: space.xs, marginTop: space.lg, marginBottom: space.xs },
  sectionTop: { flexDirection: 'row', justifyContent: 'space-between' },
});
