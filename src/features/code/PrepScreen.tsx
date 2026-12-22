import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Linking from 'expo-linking';
import { useMemo, useRef, useState } from 'react';
import { Alert, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { attempt, done } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, Segmented } from '@/ui/Choice';
import { DotGrid } from '@/ui/DotGrid';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { Row, Separator } from '@/ui/HairlineList';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import type { PrepInput, PrepStatus, PrepTrack } from './ops';
import { deletePrepItem, type PrepRow, savePrepItem, setPrepStatus, usePrepItems } from './repo';

const p = strings.prep;
const TRACKS = ['aptitude', 'sql', 'core_cs', 'java'] as const satisfies readonly PrepTrack[];
const STATUSES = ['not_started', 'learning', 'done'] as const satisfies readonly PrepStatus[];
const nextStatus = (s: PrepStatus) => STATUSES[(STATUSES.indexOf(s) + 1) % STATUSES.length];
const SQL_PRACTICE_URL = 'https://leetcode.com/studyplan/top-sql-50/';

/** Edit or add one checklist item. Keyed by the item so its fields start fresh. */
function ItemForm({
  initial,
  onSave,
  onDelete,
}: {
  initial: PrepInput;
  onSave: (v: PrepInput) => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState(initial);
  const set = (x: Partial<PrepInput>) => setV((o) => ({ ...o, ...x }));
  const ok = !!v.title.trim() && !!v.section.trim();
  return (
    <View style={styles.form}>
      <Field
        label={p.itemTitle}
        value={v.title}
        maxLength={80}
        onChangeText={(title) => set({ title })}
        input={BottomSheetTextInput}
      />
      <Field
        label={p.section}
        value={v.section}
        maxLength={40}
        onChangeText={(section) => set({ section })}
        input={BottomSheetTextInput}
      />
      <Segmented
        options={STATUSES}
        value={v.status}
        onChange={(status) => set({ status })}
        labels={p.statuses}
        accessibilityLabel={p.itemTitle}
      />
      <Field
        label={p.notes}
        value={v.notes}
        multiline
        maxLength={1000}
        onChangeText={(notes) => set({ notes })}
        input={BottomSheetTextInput}
      />
      <Button label={strings.common.save} disabled={!ok} onPress={() => onSave(v)} />
      {onDelete ? (
        <Button label={p.remove} tone="tile" onTone="alertText" onPress={onDelete} />
      ) : null}
    </View>
  );
}

/** Placement prep: Aptitude, SQL, Core CS and Java checklists with progress, status and notes. */
export function PrepScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [track, setTrack] = useState<PrepTrack>('aptitude');
  const { items, loaded } = usePrepItems();
  const sheet = useRef<SheetRef>(null);
  const seq = useRef(0);
  const [editing, setEditing] = useState<{ item?: PrepRow; key: number } | null>(null);

  const mine = useMemo(() => items.filter((i) => i.track === track), [items, track]);
  const sections = useMemo(() => {
    const groups = new Map<string, PrepRow[]>();
    for (const it of mine) groups.set(it.section, [...(groups.get(it.section) ?? []), it]);
    return [...groups].map(([title, data]) => ({ title, data }));
  }, [mine]);
  const doneCount = mine.filter((i) => i.status === 'done').length;

  function open(item?: PrepRow) {
    seq.current += 1;
    setEditing({ item, key: seq.current });
    sheet.current?.present();
  }

  function save(v: PrepInput) {
    if (attempt(() => savePrepItem(track, v, editing?.item?.id))) sheet.current?.dismiss();
  }

  function remove() {
    const item = editing?.item;
    if (!item) return;
    Alert.alert(p.remove, item.title, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.code.delete,
        style: 'destructive',
        onPress: () => done(() => deletePrepItem(item.id)) && sheet.current?.dismiss(),
      },
    ]);
  }

  const item = editing?.item;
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
            <BackHeader title={p.title} />
            <Segmented
              options={TRACKS}
              value={track}
              onChange={setTrack}
              labels={p.tracks}
              accessibilityLabel={p.title}
            />
            <View
              accessible
              accessibilityLabel={p.progressLabel(doneCount, mine.length)}
              style={styles.progress}
            >
              <Text variant="verb">{strings.sheet.progress(doneCount, mine.length)}</Text>
              <DotGrid total={mine.length} lit={doneCount} columns={14} size={10} gap={4} />
            </View>
            {track === 'sql' ? (
              <Button
                label={p.practiseSql}
                tone="tile"
                onTone="ink"
                onPress={() => Linking.openURL(SQL_PRACTICE_URL)}
              />
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        renderItem={({ item: it }) => (
          <View style={styles.item}>
            <View style={styles.fill}>
              <Row title={it.title} subtitle={it.notes ?? undefined} onPress={() => open(it)} />
            </View>
            <Chip
              role="button"
              label={p.statuses[it.status]}
              accessibilityLabel={p.statusLabel(it.title, p.statuses[it.status])}
              selected={it.status === 'done'}
              onPress={() => attempt(() => setPrepStatus(it.id, nextStatus(it.status)))}
              style={styles.status}
            />
          </View>
        )}
        ListEmptyComponent={
          loaded ? <EmptyState note={p.empty} onPress={() => open()} /> : undefined
        }
        ListFooterComponent={
          <Button
            label={p.add}
            tone="dsaTile"
            onTone="onTile"
            onPress={() => open()}
            style={styles.add}
          />
        }
      />
      <Sheet ref={sheet} title={item ? p.editItem : p.newItem}>
        {editing ? (
          <ItemForm
            key={editing.key}
            initial={{
              title: item?.title ?? '',
              section: item?.section ?? sections[sections.length - 1]?.title ?? '',
              status: item?.status ?? 'not_started',
              notes: item?.notes ?? '',
            }}
            onSave={save}
            onDelete={item ? remove : undefined}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: space.sm },
  progress: { gap: space.xs },
  section: { marginTop: space.lg, marginBottom: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  status: { minWidth: 116, paddingHorizontal: space.sm },
  form: { gap: space.md },
  add: { marginTop: space.lg },
});
