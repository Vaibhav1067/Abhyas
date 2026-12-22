import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, LinkBreak, LinkSimple, Trash } from 'phosphor-react-native';
import { memo, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DEFAULT_REST_SEC } from '@/domain/templates';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import {
  type DayItem,
  moveTemplateExercise,
  removeTemplateExercise,
  toggleSupersetWithNext,
  updateTemplateExercise,
  useDayTemplate,
} from './repo';

const t = strings.dayTemplate;

const ItemCard = memo(function ItemCard({
  item,
  next,
  first,
}: {
  item: DayItem;
  next?: DayItem;
  first: boolean;
}) {
  const { c } = useTheme();
  const [notes, setNotes] = useState(item.notes ?? '');
  const timed = item.type === 'duration' || item.type === 'distance_duration';
  const linked = !!next && item.supersetGroup !== null && next.supersetGroup === item.supersetGroup;
  const save = (p: Parameters<typeof updateTemplateExercise>[1]) =>
    attempt(() => updateTemplateExercise(item.id, p));
  const icon = (label: string, Glyph: typeof Trash, onPress: () => void, off = false) => (
    <PressableScale
      haptic
      disabled={off}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.icon, off && styles.off]}
    >
      <Glyph size={20} weight="bold" color={c.ink2} />
    </PressableScale>
  );
  return (
    <View style={[styles.card, { backgroundColor: c.tile }]}>
      <View style={styles.head}>
        <View style={styles.name}>
          {item.supersetGroup !== null ? (
            <Text variant="label" color="alertText">
              {t.supersetLabel(item.supersetGroup)}
            </Text>
          ) : null}
          <Text variant="verb" numberOfLines={2}>
            {item.name}
          </Text>
        </View>
        {icon(
          t.moveUp(item.name),
          ArrowUp,
          () => attempt(() => moveTemplateExercise(item.id, -1)),
          first,
        )}
        {icon(
          t.moveDown(item.name),
          ArrowDown,
          () => attempt(() => moveTemplateExercise(item.id, 1)),
          !next,
        )}
        {next
          ? icon(
              `${linked ? t.unlink : t.superset}, ${item.name}`,
              linked ? LinkBreak : LinkSimple,
              () => {
                try {
                  toggleSupersetWithNext(item.id);
                } catch {
                  Alert.alert(t.supersetTooBig);
                }
              },
            )
          : null}
        {icon(t.remove(item.name), Trash, () => attempt(() => removeTemplateExercise(item.id)))}
      </View>
      <Text variant="label" color="ink2">
        {t.sets}
      </Text>
      <Stepper
        value={item.targetSets}
        onChange={(v) => save({ targetSets: v })}
        min={1}
        max={10}
        accessibilityLabel={`${t.sets}, ${item.name}`}
      />
      {timed ? null : (
        <>
          <Text variant="label" color="ink2">
            {t.repMin}
          </Text>
          <Stepper
            value={item.repMin ?? 8}
            onChange={(v) => save({ repMin: v, repMax: Math.max(v, item.repMax ?? v) })}
            min={1}
            max={50}
            accessibilityLabel={`${t.repMin}, ${item.name}`}
          />
          <Text variant="label" color="ink2">
            {t.repMax}
          </Text>
          <Stepper
            value={item.repMax ?? 12}
            onChange={(v) => save({ repMax: v, repMin: Math.min(v, item.repMin ?? v) })}
            min={1}
            max={50}
            accessibilityLabel={`${t.repMax}, ${item.name}`}
          />
        </>
      )}
      <Text variant="label" color="ink2">
        {t.rest}
      </Text>
      <Stepper
        value={item.restSec ?? DEFAULT_REST_SEC}
        onChange={(v) => save({ restSec: v })}
        step={15}
        min={15}
        max={600}
        unit={strings.workout.seconds}
        accessibilityLabel={`${t.rest}, ${item.name}`}
      />
      <Field
        label={t.notes}
        boxTone="bg"
        placeholder={t.notesPlaceholder}
        value={notes}
        maxLength={200}
        onChangeText={setNotes}
        onEndEditing={() => notes !== (item.notes ?? '') && save({ notes })}
      />
    </View>
  );
});

/** One split day's exercises: sets, rep range, rest, notes, supersets, order. */
export function DayTemplateScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { day, items, loaded } = useDayTemplate(id);
  const add = () =>
    id && router.push({ pathname: '/train/library', params: { mode: 'template', id } });
  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={3}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        renderItem={({ item, index }) => (
          <ItemCard item={item} next={items[index + 1]} first={index === 0} />
        )}
        ListHeaderComponent={<BackHeader title={day?.name ?? ''} />}
        ListEmptyComponent={loaded ? <EmptyState note={t.empty} onPress={add} /> : undefined}
        ListFooterComponent={
          <Button label={t.add} tone="sessionTile" onTone="onSession" onPress={add} />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side, gap: bento.gap },
  card: {
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: bento.pad,
    gap: space.xs,
  },
  // the actions wrap under the name, as on the live workout's cards
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  name: { width: '100%', gap: 2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
});
