import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { attempt } from '@/features/fuel/attempt';
import {
  clearToday,
  markRest,
  markSkipped,
  missedSession,
  moveToTomorrow,
  type Overrides,
  planFor,
  type Program,
  swapToday,
  weekDates,
} from '@/domain/schedule';
import { estimateMinutes } from '@/domain/templates';
import { isDeloadWeek, monthStart, prCount } from '@/domain/progress';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { LiveDot } from '@/ui/LiveDot';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Headline, Text } from '@/ui/Text';
import { isoWeekday } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { kg } from './useNow';

import {
  advanceRotation,
  type DayWithItems,
  ensureDayTemplates,
  setTrainPlan,
  startWorkout,
  syncRotation,
  useActivePlan,
  useActiveWorkout,
  useBodyWeights,
  useDoneSets,
  useExercises,
  useWorkoutsBetween,
} from './repo';

const minutesOf = (d: DayWithItems) =>
  estimateMinutes(d.items.map((i) => ({ sets: i.targetSets, restSec: i.restSec })));

/** The hero tile's circle. Only drawn: a real button here swallowed the tap and did nothing. */
const Arrow = () => (
  <View
    pointerEvents="none"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Button variant="circle" label={strings.train.begin} size={54} />
  </View>
);

/** Train: today's split day with Begin, the week as 7 tiles, quick controls, split and library. */
export function TrainScreen() {
  const { c } = useTheme();
  const today = useToday();
  const { settings } = useSettings();
  const plan = useActivePlan();
  const { workout: running } = useActiveWorkout();
  const week = weekDates(today);
  const { list: weekWorkouts } = useWorkoutsBetween(week[0], week[6]);
  const { list: library } = useExercises();
  const monthSets = useDoneSets(monthStart(today));
  const { list: weighIns } = useBodyWeights();
  const sheet = useRef<SheetRef>(null);
  const [picking, setPicking] = useState<'swap' | 'different'>('swap');

  useEffect(() => {
    attempt(() => {
      ensureDayTemplates();
      syncRotation();
    });
  }, [plan.days.length, today]);

  const prs = prCount(monthSets, monthStart(today));
  const { overrides, missedHandled } = settings.trainPlan;
  const program: Program | null = plan.program
    ? { mode: plan.program.mode, days: plan.days, rotationIndex: plan.rotationIndex }
    : null;
  const doneDays = useMemo(
    () => new Set(weekWorkouts.filter((w) => w.status === 'done').map((w) => w.day)),
    [weekWorkouts],
  );
  const doneToday = doneDays.has(today);
  const planned = program ? planFor(program, overrides, today, today) : { kind: 'none' as const };
  const day =
    planned.kind === 'day' ? (plan.days.find((d) => d.id === planned.day.id) ?? null) : null;
  const missed = program ? missedSession(program, overrides, today, doneDays, missedHandled) : null;

  const missedText = missed
    ? strings.train.missed(missed.day.name, strings.split.weekdays[isoWeekday(missed.date) - 1])
    : '';

  const savePlan = (o: Overrides, handled = missedHandled) =>
    attempt(() => setTrainPlan({ overrides: o, missedHandled: handled }));
  const deloadNow = isDeloadWeek(
    plan.program?.startedDay ?? null,
    plan.program?.deloadEveryWeeks ?? null,
    today,
  );
  const prefs = { overload: settings.overload, deload: deloadNow };

  function begin(programDayId: string | null) {
    if (attempt(() => startWorkout(programDayId, prefs))) router.push('/train/workout');
  }

  function pick(id: string | null) {
    sheet.current?.dismiss();
    if (picking === 'different' || !program || !id) return begin(id);
    savePlan(swapToday(program, overrides, today, id));
  }

  const headline = running
    ? strings.train.inProgress
    : !program
      ? strings.train.noSplit
      : doneToday
        ? strings.train.doneToday
        : planned.kind === 'day'
          ? planned.day.name
          : planned.kind === 'skipped'
            ? strings.train.skipped
            : planned.kind === 'rest'
              ? strings.train.restDay
              : strings.train.freeDay;

  return (
    <Screen
      overlay={
        <Sheet
          ref={sheet}
          title={picking === 'swap' ? strings.train.pickDay : strings.train.pickWorkout}
        >
          <View>
            {plan.days
              .filter((d) => d.kind !== 'rest')
              .map((d) => (
                <View key={d.id}>
                  <Row
                    title={d.name}
                    subtitle={strings.train.meta(d.items.length, minutesOf(d))}
                    onPress={() => pick(d.id)}
                  />
                  <Separator />
                </View>
              ))}
            {picking === 'different' ? (
              <Row title={strings.train.emptyWorkout} onPress={() => pick(null)} />
            ) : null}
          </View>
        </Sheet>
      }
    >
      <View style={styles.header}>
        <Headline>{`${headline.replace(/\.$/, '')}.`}</Headline>
      </View>

      {running ? (
        <BentoTile
          tone="sessionTile"
          rows={2}
          breathe
          onPress={() => router.push('/train/workout')}
          accessibilityLabel={strings.train.resume}
        >
          <View style={styles.inline}>
            <LiveDot />
            <Text variant="label" color="onSession2">
              {strings.train.inProgress}
            </Text>
          </View>
          <View style={styles.bottomRow}>
            <Text variant="title" color="onSession" style={styles.flex}>
              {strings.train.resume}
            </Text>
            <Arrow />
          </View>
        </BentoTile>
      ) : !program ? (
        <EmptyState
          note={strings.train.noSplitNote}
          onPress={() => router.push('/settings/split')}
        />
      ) : (
        <BentoTile
          tone="sessionTile"
          rows={2}
          breathe={!!day && !doneToday}
          onPress={() => begin(day?.id ?? null)}
          accessibilityLabel={`${strings.train.begin}, ${day?.name ?? strings.train.emptyWorkout}`}
        >
          <Text variant="label" color="onSession2">
            {day ? strings.train.meta(day.items.length, minutesOf(day)) : strings.train.beginEmpty}
          </Text>
          <View style={styles.bottomRow}>
            <Text variant="title" color="onSession" numberOfLines={2} style={styles.flex}>
              {day ? day.name : strings.train.emptyWorkout}
            </Text>
            <Arrow />
          </View>
        </BentoTile>
      )}

      {missed && !running ? (
        <BentoTile rows={2}>
          <Text variant="body">{missedText}</Text>
          <View style={[styles.bottomRow, styles.gap]}>
            <Chip
              role="button"
              label={strings.train.missedYes}
              selected
              onPress={() =>
                program &&
                savePlan(swapToday(program, overrides, today, missed.day.id), missed.date)
              }
            />
            <Chip
              role="button"
              label={strings.train.missedNo}
              selected={false}
              onPress={() => savePlan(overrides, missed.date)}
            />
          </View>
        </BentoTile>
      ) : null}

      {program && !running && !doneToday ? (
        <ChipRow>
          {planned.kind === 'day' ? (
            <>
              <Chip
                role="button"
                label={strings.train.swap}
                selected={false}
                onPress={() => {
                  setPicking('swap');
                  sheet.current?.present();
                }}
              />
              <Chip
                role="button"
                label={strings.train.moveTomorrow}
                selected={false}
                onPress={() => savePlan(moveToTomorrow(program, overrides, today))}
              />
              <Chip
                role="button"
                label={strings.train.skip}
                selected={false}
                onPress={() => {
                  if (program.mode === 'rotation') attempt(advanceRotation);
                  savePlan(markSkipped(overrides, today));
                }}
              />
              <Chip
                role="button"
                label={strings.train.rest}
                selected={false}
                onPress={() => savePlan(markRest(overrides, today))}
              />
            </>
          ) : null}
          <Chip
            role="button"
            label={strings.train.different}
            selected={false}
            onPress={() => {
              setPicking('different');
              sheet.current?.present();
            }}
          />
          {overrides[today] ? (
            <Chip
              role="button"
              label={strings.train.undoToday}
              selected={false}
              onPress={() => savePlan(clearToday(overrides, today))}
            />
          ) : null}
        </ChipRow>
      ) : null}

      <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
        {`${strings.train.week} · ${strings.train.weekDone(doneDays.size)}`}
      </Text>
      <View style={styles.week}>
        {week.map((date, i) => {
          const p = program ? planFor(program, overrides, date, today) : null;
          const done = doneDays.has(date);
          const rest =
            !done && (!p || p.kind === 'rest' || p.kind === 'skipped' || p.kind === 'none');
          const name = p && p.kind !== 'none' && p.day ? p.day.name : '';
          return (
            <View
              key={date}
              accessible
              accessibilityLabel={strings.train.weekDayLabel(
                strings.split.weekdays[i],
                name,
                done,
                date === today,
              )}
              style={[
                styles.dayTile,
                { backgroundColor: done ? c.sessionTile : c.tile },
                rest && styles.dim,
              ]}
            >
              {/* seven columns can't grow with the font: TalkBack reads the full label */}
              <Text variant="label" color={done ? 'onSession2' : 'ink2'} maxFontSizeMultiplier={1}>
                {strings.split.weekdays[i]}
              </Text>
              <Text
                variant="caption"
                color={done ? 'onSession' : 'ink'}
                numberOfLines={2}
                maxFontSizeMultiplier={1}
              >
                {name}
              </Text>
              {date === today ? <LiveDot /> : null}
            </View>
          );
        })}
      </View>

      <BentoRow>
        <BentoTile
          rows={2}
          onPress={() => router.push('/train/split')}
          accessibilityLabel={`${strings.train.mySplit}, ${plan.program?.name ?? strings.settings.noSplit}`}
        >
          <Text variant="label" color="ink2">
            {strings.train.mySplit}
          </Text>
          <Text variant="verb" numberOfLines={2} style={styles.bottom}>
            {plan.program?.name ?? strings.settings.noSplit}
          </Text>
        </BentoTile>
        <BentoTile
          rows={2}
          onPress={() => router.push('/train/library')}
          accessibilityLabel={strings.train.libraryNote(library.length)}
        >
          <Text variant="label" color="ink2">
            {strings.train.library}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={library.length} size={40} />
          </View>
        </BentoTile>
      </BentoRow>
      {deloadNow ? (
        <BentoTile
          tone="sticker"
          accessibilityLabel={`${strings.train.deloadWeek} ${strings.train.deloadNote}`}
        >
          <Text variant="verb" color="onSticker">
            {strings.train.deloadWeek}
          </Text>
          <Text variant="caption" color="onSticker">
            {strings.train.deloadNote}
          </Text>
        </BentoTile>
      ) : null}
      <BentoRow>
        <BentoTile
          rows={2}
          onPress={() => router.push('/train/history')}
          accessibilityLabel={`${strings.train.prsMonth}, ${prs}`}
        >
          <Text variant="label" color="ink2">
            {strings.train.prsMonth}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={prs} size={40} />
          </View>
        </BentoTile>
        <BentoTile
          rows={2}
          onPress={() => router.push('/train/body')}
          accessibilityLabel={`${strings.train.body}, ${weighIns[0] ? `${kg(weighIns[0].weightKg)} ${strings.units.kg}` : strings.train.noWeight}`}
        >
          <Text variant="label" color="ink2">
            {strings.train.body}
          </Text>
          <View style={styles.bottom}>
            {weighIns[0] ? (
              <DotNumber value={kg(weighIns[0].weightKg)} size={40} />
            ) : (
              <Text variant="verb">{strings.train.noWeight}</Text>
            )}
          </View>
        </BentoTile>
      </BentoRow>
      <BentoRow>
        <BentoTile
          onPress={() => router.push('/train/history')}
          accessibilityLabel={strings.train.history}
        >
          <Text variant="verb" style={styles.bottom}>
            {strings.train.history}
          </Text>
        </BentoTile>
        <BentoTile
          onPress={() => router.push('/train/cardio')}
          accessibilityLabel={strings.train.cardio}
        >
          <Text variant="verb" style={styles.bottom}>
            {strings.train.cardio}
          </Text>
        </BentoTile>
      </BentoRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginTop: space.xs, marginBottom: space.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bottomRow: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  gap: { gap: space.xs },
  flex: { flex: 1 },
  bottom: { marginTop: 'auto' },
  section: { marginTop: space.md },
  week: { flexDirection: 'row', gap: 3 },
  dayTile: {
    flex: 1,
    minHeight: bento.row,
    borderRadius: 12,
    borderCurve: 'continuous',
    // narrow sides so "Upper" and "Lower" stay on one line on a 360 dp phone
    paddingVertical: 5,
    paddingHorizontal: 3,
    gap: 2,
  },
  dim: { opacity: 0.45 },
});
