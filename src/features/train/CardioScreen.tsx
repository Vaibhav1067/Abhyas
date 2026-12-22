import { Trash } from 'phosphor-react-native';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { attempt, done } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { Row, Separator } from '@/ui/HairlineList';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { Card } from './components/Card';
import { CARDIO_KM_MAX, CARDIO_MIN, CARDIO_TYPES } from './logs';
import { type CardioEntry, logCardio, setCardioDeleted, useCardio } from './repo';

type CardioType = (typeof CARDIO_TYPES)[number];
const label = (t: string) => strings.cardio.types[t as CardioType] ?? t;

/** Cardio (spec §7.2): a manual log of type, minutes and distance. */
export function CardioScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { list, loaded } = useCardio();
  const [type, setType] = useState<CardioType>('run');
  const [minutes, setMinutes] = useState(30);
  const [km, setKm] = useState('');
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const k = strings.cardio;

  const kmText = km.trim().replace(',', '.');
  const kmValue = kmText ? Number(kmText) : null;
  const kmBad = kmValue !== null && !(kmValue > 0 && kmValue <= CARDIO_KM_MAX);

  const remove = (id: string) => {
    if (!done(() => setCardioDeleted(id, true))) return;
    setUndo(undoState(k.removed, () => attempt(() => setCardioDeleted(id, false))));
  };

  const renderItem = ({ item }: { item: CardioEntry }) => (
    <Row
      title={label(item.type)}
      subtitle={`${dayLabel(item.day, today)} · ${k.row(item.minutes, item.distanceKm)}`}
      actions={[{ icon: Trash, label: strings.body.remove, onPress: () => remove(item.id) }]}
    />
  );

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        renderItem={renderItem}
        ItemSeparatorComponent={Separator}
        initialNumToRender={15}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={k.title} />
            <Card>
              <Text variant="label" color="ink2">
                {k.type}
              </Text>
              <ChipRow>
                {CARDIO_TYPES.map((t) => (
                  <Chip
                    key={t}
                    label={label(t)}
                    role="radio"
                    selected={type === t}
                    onPress={() => setType(t)}
                  />
                ))}
              </ChipRow>
              <Text variant="label" color="ink2">
                {k.minutes}
              </Text>
              <Stepper
                value={minutes}
                onChange={setMinutes}
                step={5}
                min={CARDIO_MIN.min}
                max={CARDIO_MIN.max}
                unit={strings.units.min}
                accessibilityLabel={k.minutes}
              />
              <Field
                label={k.distance}
                suffix={k.km}
                keyboardType="decimal-pad"
                maxLength={6}
                value={km}
                boxTone="bg"
                error={kmBad ? k.invalidKm : undefined}
                onChangeText={setKm}
              />
              <Button
                label={k.add}
                tone="sessionTile"
                onTone="onSession"
                onPress={() => {
                  if (kmBad) return;
                  if (attempt(() => logCardio({ type, minutes, distanceKm: kmValue }))) setKm('');
                }}
              />
            </Card>
            <Text variant="label" color="ink2" style={styles.entries}>
              {k.entries}
            </Text>
          </View>
        }
        ListEmptyComponent={loaded ? <EmptyState note={k.empty} rows={1} /> : undefined}
      />
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: bento.gap, marginBottom: space.xs },
  entries: { marginTop: space.md },
});
