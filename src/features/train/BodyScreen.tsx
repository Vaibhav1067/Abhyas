import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { Trash } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { movingAverage } from '@/domain/progress';
import { attempt, done } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { Row, Separator } from '@/ui/HairlineList';
import { LineChart } from '@/ui/LineChart';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { Card } from './components/Card';
import { BODY_KG, MEASURE_CM, MEASURE_KEYS, type MeasureKey } from './logs';
import {
  saveBodyWeight,
  saveMeasurements,
  setBodyWeightDeleted,
  setMeasurementDeleted,
  useBodyWeights,
  useLatestMeasurements,
} from './repo';
import { kg } from './useNow';

type Entry = ReturnType<typeof useBodyWeights>['list'][number];
const SHOWN = 30;
const DEFAULT_KG = 70;
const tenth = (n: number) => Math.round(n * 10) / 10;

/** Tape measurements: any subset of the six, each 10–300 cm. */
function MeasureForm({ onSaved }: { onSaved: () => void }) {
  const [values, setValues] = useState<Partial<Record<MeasureKey, string>>>({});
  const num = (k: MeasureKey) => {
    const t = values[k]?.trim().replace(',', '.');
    return t ? Number(t) : null;
  };
  const bad = (k: MeasureKey) => {
    const n = num(k);
    return n !== null && !(n >= MEASURE_CM.min && n <= MEASURE_CM.max);
  };
  const any = MEASURE_KEYS.some((k) => num(k) !== null);
  return (
    <View style={styles.sheet}>
      {MEASURE_KEYS.map((k) => (
        <Field
          key={k}
          input={BottomSheetTextInput}
          label={strings.body.measureNames[k]}
          suffix={strings.body.cm}
          keyboardType="decimal-pad"
          maxLength={5}
          value={values[k] ?? ''}
          error={bad(k) ? strings.body.invalid : undefined}
          onChangeText={(t) => setValues((v) => ({ ...v, [k]: t }))}
        />
      ))}
      <Button
        label={strings.common.save}
        tone="sessionTile"
        onTone="onSession"
        disabled={!any || MEASURE_KEYS.some(bad)}
        onPress={() => {
          const out = Object.fromEntries(MEASURE_KEYS.map((k) => [k, num(k)]));
          if (attempt(() => saveMeasurements(out))) onSaved();
        }}
      />
    </View>
  );
}

/** Body (spec §7.2): weigh-ins with a 7-day moving average, and optional tape measurements. */
export function BodyScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { list, loaded } = useBodyWeights();
  const latest = useLatestMeasurements();
  const [weight, setWeight] = useState<number | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [editKg, setEditKg] = useState(DEFAULT_KG);
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = () => setUndo(null);
  const editSheet = useRef<SheetRef>(null);
  const measureSheet = useRef<SheetRef>(null);
  const b = strings.body;

  const avg = movingAverage(
    list.map((e) => ({ day: e.day, weightKg: e.weightKg, at: e.createdAt })),
  );
  const shown = avg.slice(-SHOWN);
  const value = weight ?? list[0]?.weightKg ?? DEFAULT_KG;

  function remove(id: string) {
    editSheet.current?.dismiss();
    if (!done(() => setBodyWeightDeleted(id, true))) return;
    setUndo(undoState(b.removed, () => attempt(() => setBodyWeightDeleted(id, false))));
  }

  const renderItem = ({ item }: { item: Entry }) => (
    <Row
      title={`${kg(item.weightKg)} ${strings.units.kg}`}
      subtitle={dayLabel(item.day, today)}
      onPress={() => {
        setEditing(item);
        setEditKg(item.weightKg);
        editSheet.current?.present();
      }}
      actions={[{ icon: Trash, label: b.remove, onPress: () => remove(item.id) }]}
    />
  );

  const measured = latest
    ? MEASURE_KEYS.filter((k) => latest[k] != null)
        .map((k) => `${b.measureNames[k]} ${kg(latest[k])}`)
        .join(' · ')
    : b.measuresNone;

  const header = (
    <View style={styles.top}>
      <BackHeader title={b.title} />
      <Card label={avg.length ? `${b.average} ${kg(avg[avg.length - 1].avg)}` : undefined}>
        <Text variant="label" color="ink2">
          {b.average}
        </Text>
        <DotNumber value={avg.length ? kg(avg[avg.length - 1].avg) : '–'} size={40} />
        {shown.length > 1 ? (
          <LineChart
            data={shown.map((p) => p.avg)}
            xLabels={[dayLabel(shown[0].day, today), dayLabel(shown[shown.length - 1].day, today)]}
            format={kg}
            accessibilityLabel={strings.progress.trend(
              b.averageLabel,
              kg(shown[0].avg),
              kg(shown[shown.length - 1].avg),
            )}
          />
        ) : null}
      </Card>
      <Card>
        <Stepper
          value={value}
          onChange={(n) => setWeight(tenth(n))}
          step={0.1}
          min={BODY_KG.min}
          max={BODY_KG.max}
          unit={strings.units.kg}
          format={kg}
          accessibilityLabel={b.weight}
        />
        <Button
          label={b.add}
          tone="sessionTile"
          onTone="onSession"
          onPress={() => attempt(() => saveBodyWeight({ day: today, weightKg: value }))}
        />
      </Card>
      <Card>
        <Text variant="label" color="ink2">
          {b.measures}
        </Text>
        <Text variant="body">{measured}</Text>
        <View style={styles.buttons}>
          <Button
            label={b.measuresAdd}
            tone="bg"
            onTone="ink"
            onPress={() => measureSheet.current?.present()}
          />
          {latest ? (
            <Button
              label={b.remove}
              tone="bg"
              onTone="alertText"
              onPress={() => {
                if (!done(() => setMeasurementDeleted(latest.id, true))) return;
                setUndo(
                  undoState(b.measuresRemoved, () =>
                    attempt(() => setMeasurementDeleted(latest.id, false)),
                  ),
                );
              }}
            />
          ) : null}
        </View>
      </Card>
      <Text variant="label" color="ink2" style={styles.entries}>
        {b.entries}
      </Text>
    </View>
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
        ListHeaderComponent={header}
        ListEmptyComponent={loaded ? <EmptyState note={b.empty} rows={1} /> : undefined}
      />
      <Sheet ref={editSheet} title={b.edit}>
        {editing ? (
          <View style={styles.sheet}>
            <Text variant="body" color="ink2">
              {dayLabel(editing.day, today)}
            </Text>
            <Stepper
              value={editKg}
              onChange={(n) => setEditKg(tenth(n))}
              step={0.1}
              min={BODY_KG.min}
              max={BODY_KG.max}
              unit={strings.units.kg}
              format={kg}
              accessibilityLabel={b.weight}
            />
            <Button
              label={strings.common.save}
              tone="sessionTile"
              onTone="onSession"
              onPress={() => {
                if (
                  attempt(() => saveBodyWeight({ day: editing.day, weightKg: editKg }, editing.id))
                ) {
                  editSheet.current?.dismiss();
                }
              }}
            />
            <Button
              label={b.remove}
              tone="tile"
              onTone="alertText"
              onPress={() => remove(editing.id)}
            />
          </View>
        ) : (
          <View />
        )}
      </Sheet>
      <Sheet ref={measureSheet} title={b.measuresTitle}>
        <MeasureForm onSaved={() => measureSheet.current?.dismiss()} />
      </Sheet>
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: bento.gap, marginBottom: space.xs },
  entries: { marginTop: space.md },
  sheet: { gap: space.sm },
  // stacked: side by side the two labels don't fit a 360 dp phone
  buttons: { gap: space.xs },
});
