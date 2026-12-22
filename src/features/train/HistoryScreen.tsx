import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { attendanceLevels, dayVolumes, groupSets } from '@/domain/progress';
import { groupOf, LOW_WEEKLY_SETS, MUSCLE_GROUPS } from '@/domain/templates';
import { attempt } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { BarChart } from '@/ui/BarChart';
import { Button } from '@/ui/Button';
import { Chip, ChipRow, Toggle } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { Heatmap } from '@/ui/Heatmap';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { addDays, weekStart } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { Card } from './components/Card';
import { type HistoryRow, logPastWorkout, useActivePlan, useDoneSets, useHistory } from './repo';
import { kg } from './useNow';

const WEEKS = 18;
const MAX_DAYS_AGO = 60;

/** Logs a session for an earlier day (never today or later): pick the day and the split day. */
function PastLog({ onOpen }: { onOpen: (id: string) => void }) {
  const today = useToday();
  const { settings } = useSettings();
  const plan = useActivePlan();
  const days = plan.days.filter((d) => d.kind !== 'rest');
  const [ago, setAgo] = useState(1);
  const [dayId, setDayId] = useState<string | null>(null);
  const [copy, setCopy] = useState(true);
  const p = strings.pastLog;
  return (
    <View style={styles.sheet}>
      <Text variant="label" color="ink2">
        {p.day}
      </Text>
      <Stepper
        value={ago}
        onChange={setAgo}
        min={1}
        max={MAX_DAYS_AGO}
        format={(n) => dayLabel(addDays(today, -n), today)}
        accessibilityLabel={p.day}
      />
      <Text variant="label" color="ink2">
        {p.which}
      </Text>
      <ChipRow>
        {days.map((d) => (
          <Chip
            key={d.id}
            label={d.name}
            role="radio"
            selected={dayId === d.id}
            onPress={() => setDayId(d.id)}
          />
        ))}
        <Chip
          label={strings.train.emptyWorkout}
          role="radio"
          selected={dayId === null}
          onPress={() => setDayId(null)}
        />
      </ChipRow>
      {dayId ? (
        <View style={styles.toggle}>
          <View style={styles.flex}>
            <Text variant="body">{p.copyLast}</Text>
            <Text variant="caption" color="ink2">
              {p.copyNote}
            </Text>
          </View>
          <Toggle value={copy} onChange={setCopy} accessibilityLabel={p.copyLast} />
        </View>
      ) : null}
      <Button
        label={p.start}
        tone="sessionTile"
        onTone="onSession"
        onPress={() => {
          const id = attempt(() =>
            logPastWorkout({
              programDayId: dayId,
              day: addDays(today, -ago),
              copyLast: copy,
              prefs: { overload: settings.overload },
            }),
          );
          if (id) onOpen(id);
        }}
      />
    </View>
  );
}

/** Train history (spec §7.2): attendance, weekly sets per muscle, split-day volume, sessions. */
export function HistoryScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const from = addDays(weekStart(today), -(WEEKS - 1) * 7);
  // shortcut: charts only read the last 18 weeks of sets; "last 8 sessions" of a day that ran
  // less than every other week shows fewer. Widen `from` if that ever matters.
  const rows = useDoneSets(from);
  const { list, loaded } = useHistory();
  const plan = useActivePlan();
  const days = plan.days.filter((d) => d.kind !== 'rest');
  const [dayId, setDayId] = useState<string | null>(null);
  const shownDay = days.find((d) => d.id === dayId) ?? days[0];
  const sheet = useRef<SheetRef>(null);

  const levels = attendanceLevels(new Set(rows.map((r) => r.day)), from, today);
  const groups = groupSets(rows, weekStart(today), today, (m) => groupOf(m) ?? null);
  const shownId = shownDay?.id;
  const volumes = shownId ? dayVolumes(rows, shownId) : [];
  const h = strings.history;

  const header = (
    <View style={styles.top}>
      <BackHeader title={h.title} />
      <Button label={h.logPast} tone="tile" onTone="ink" onPress={() => sheet.current?.present()} />
      <Card>
        <Text variant="label" color="ink2">
          {h.attendance}
        </Text>
        <View style={styles.chart}>
          <Heatmap
            levels={levels}
            tone="sessionTile"
            accessibilityLabel={h.attendanceLabel(levels.filter(Boolean).length)}
          />
        </View>
      </Card>
      <Card>
        <Text variant="label" color="ink2">
          {h.muscleWeek}
        </Text>
        <BarChart
          height={140}
          data={MUSCLE_GROUPS.map((g) => {
            const value = groups.get(g) ?? 0;
            return { value, goal: LOW_WEEKLY_SETS, hit: value >= LOW_WEEKLY_SETS };
          })}
          xLabels={MUSCLE_GROUPS.map((g) => strings.groups[g])}
          accessibilityLabel={`${h.muscleLabel}: ${MUSCLE_GROUPS.map((g) => `${strings.groups[g]} ${groups.get(g) ?? 0}`).join(', ')}`}
        />
      </Card>
      {shownDay ? (
        <Card>
          <Text variant="label" color="ink2">
            {h.dayVolume(shownDay.name)}
          </Text>
          <ChipRow>
            {days.map((d) => (
              <Chip
                key={d.id}
                label={d.name}
                role="radio"
                selected={d.id === shownDay.id}
                onPress={() => setDayId(d.id)}
              />
            ))}
          </ChipRow>
          {volumes.length ? (
            <BarChart
              height={140}
              data={volumes.map((v) => ({ value: v.volumeKg, goal: 0, hit: false }))}
              xLabels={[
                dayLabel(volumes[0].day, today),
                dayLabel(volumes[volumes.length - 1].day, today),
              ]}
              accessibilityLabel={strings.progress.trend(
                h.dayVolumeLabel(shownDay.name),
                kg(volumes[0].volumeKg),
                kg(volumes[volumes.length - 1].volumeKg),
              )}
            />
          ) : (
            <Text variant="body" color="ink2" style={styles.chart}>
              {h.noDayVolume}
            </Text>
          )}
        </Card>
      ) : null}
      <Text variant="label" color="ink2" style={styles.sessions}>
        {h.sessions}
      </Text>
    </View>
  );

  const renderItem = ({ item }: { item: HistoryRow }) => (
    <Row
      title={item.dayName ?? h.free}
      subtitle={h.row(dayLabel(item.day, today), item.sets)}
      accessibilityLabel={[
        item.dayName ?? h.free,
        h.row(dayLabel(item.day, today), item.sets),
        item.prs && h.prs(item.prs),
      ]
        .filter(Boolean)
        .join(', ')}
      trailing={
        item.prs ? (
          <Text variant="label" color="alertText">
            {h.prs(item.prs)}
          </Text>
        ) : undefined
      }
      onPress={() => router.push({ pathname: '/train/detail', params: { id: item.id } })}
    />
  );

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={list}
        keyExtractor={(w) => w.id}
        renderItem={renderItem}
        ItemSeparatorComponent={Separator}
        initialNumToRender={12}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loaded ? (
            <EmptyState note={h.empty} onPress={() => sheet.current?.present()} />
          ) : undefined
        }
      />
      <Sheet ref={sheet} title={strings.pastLog.title}>
        <PastLog
          onOpen={(id) => {
            sheet.current?.dismiss();
            router.push({ pathname: '/train/workout', params: { id } });
          }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: bento.gap, marginBottom: space.xs },
  chart: { marginTop: space.xs },
  sessions: { marginTop: space.md },
  sheet: { gap: space.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
