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
import { weekTrail } from '@/domain/weekTrail';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { bento, space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { LiveDot } from '@/ui/LiveDot';
import { Poster } from '@/ui/Poster';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Headline, Text } from '@/ui/Text';
import { addDays, isoWeekday } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { MuscleTile } from './components/MuscleTile';
import { WeekTrail } from './components/WeekTrail';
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
  useWorkoutsBetween,
} from './repo';

const minutesOf = (d: DayWithItems) =>
  estimateMinutes(d.items.map((i) => ({ sets: i.targetSets, restSec: i.restSec })));

const ARROW = 54;
/** the hero tile's letters, under its label */
const POSTER = 138;

/** The hero tile's circle. Only drawn: a real button here swallowed the tap and did nothing. */
const Arrow = () => (
  <View
    pointerEvents="none"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Button variant="circle" label={strings.train.begin} size={ARROW} />
  </View>
);

/** Train: today's split day with Begin, the week as a trail, the body, then a quiet list of the rest. */
export function TrainScreen() {
  const today = useToday();
  const { settings } = useSettings();
  const plan = useActivePlan();
  const { workout: running } = useActiveWorkout();
  const week = weekDates(today);
  const { list: weekWorkouts } = useWorkoutsBetween(week[0], week[6]);
  const weekAgo = addDays(today, -6);
  const monthFrom = monthStart(today);
  const doneSets = useDoneSets(monthFrom < weekAgo ? monthFrom : weekAgo);
  const { list: weighIns } = useBodyWeights();
  const sheet = useRef<SheetRef>(null);
  /** what the sheet asks: what to change, or which day */
  const [picking, setPicking] = useState<'swap' | 'different' | null>(null);

  useEffect(() => {
    attempt(() => {
      ensureDayTemplates();
      syncRotation();
    });
  }, [plan.days.length, today]);

  const prs = prCount(doneSets, monthFrom);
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
  const runningName =
    plan.days.find((d) => d.id === running?.programDayId)?.name ?? strings.train.emptyWorkout;
  const missed = program ? missedSession(program, overrides, today, doneDays, missedHandled) : null;

  const missedText = missed
    ? strings.train.missed(missed.day.name, strings.split.weekdays[isoWeekday(missed.date) - 1])
    : '';

  const trail = weekTrail(week, today, doneDays, (date) =>
    program ? planFor(program, overrides, date, today) : null,
  );

  const savePlan = (o: Overrides, handled = missedHandled) =>
    attempt(() => setTrainPlan({ overrides: o, missedHandled: handled }));
  const deloadNow = isDeloadWeek(
    plan.program?.startedDay ?? null,
    plan.program?.deloadEveryWeeks ?? null,
    today,
  );

  /** A split day is previewed first; an empty workout has nothing to show and starts at once. */
  function begin(dayId: string | null) {
    // navigate, not push: a double tap must not leave a second preview under the workout
    if (dayId) return router.navigate({ pathname: '/train/start', params: { dayId } });
    const prefs = { overload: settings.overload, deload: deloadNow };
    if (attempt(() => startWorkout(null, prefs))) router.push('/train/workout');
  }

  /** One of the sheet's changes to today's plan. */
  function change(o: Overrides) {
    sheet.current?.dismiss();
    savePlan(o);
  }

  function pick(id: string | null) {
    sheet.current?.dismiss();
    if (picking === 'different' || !program || !id) return begin(id);
    savePlan(swapToday(program, overrides, today, id));
  }

  // a planned or running workout is named by its tile
  const headline =
    running || !program
      ? strings.train.title
      : doneToday
        ? strings.train.doneToday
        : planned.kind === 'day'
          ? strings.train.title
          : planned.kind === 'skipped'
            ? strings.train.skipped
            : planned.kind === 'rest'
              ? strings.train.restDay
              : strings.train.freeDay;
  const splitName = plan.program?.name ?? strings.settings.noSplit;
  const weight = weighIns[0] && `${kg(weighIns[0].weightKg)} ${strings.units.kg}`;

  return (
    <Screen
      overlay={
        <Sheet
          ref={sheet}
          title={
            picking === 'swap'
              ? strings.train.pickDay
              : picking === 'different'
                ? strings.train.pickWorkout
                : strings.train.changeToday
          }
        >
          {picking ? (
            <HairlineList>
              {plan.days
                .filter((d) => d.kind !== 'rest')
                .map((d) => (
                  <Row
                    key={d.id}
                    title={d.name}
                    subtitle={strings.train.meta(d.items.length, minutesOf(d))}
                    onPress={() => pick(d.id)}
                  />
                ))}
              {picking === 'different' ? (
                <Row title={strings.train.emptyWorkout} onPress={() => pick(null)} />
              ) : null}
            </HairlineList>
          ) : program ? (
            <HairlineList>
              {overrides[today] ? (
                <Row
                  title={strings.train.undoToday}
                  onPress={() => change(clearToday(overrides, today))}
                />
              ) : null}
              {planned.kind === 'day'
                ? [
                    <Row
                      key="swap"
                      title={strings.train.swap}
                      onPress={() => setPicking('swap')}
                    />,
                    <Row
                      key="move"
                      title={strings.train.moveTomorrow}
                      onPress={() => change(moveToTomorrow(program, overrides, today))}
                    />,
                    <Row
                      key="rest"
                      title={strings.train.rest}
                      onPress={() => change(markRest(overrides, today))}
                    />,
                    <Row
                      key="skip"
                      title={strings.train.skip}
                      onPress={() => {
                        if (program.mode === 'rotation') attempt(advanceRotation);
                        change(markSkipped(overrides, today));
                      }}
                    />,
                  ]
                : null}
              <Row title={strings.train.different} onPress={() => setPicking('different')} />
            </HairlineList>
          ) : null}
        </Sheet>
      }
    >
      <View style={styles.header}>
        <View style={styles.headline}>
          <Headline>{headline}</Headline>
        </View>
        {program && !running && !doneToday ? (
          <PressableScale
            haptic
            accessibilityLabel={strings.train.changeToday}
            onPress={() => {
              setPicking(null);
              sheet.current?.present();
            }}
            style={styles.change}
          >
            <Text variant="verb" color="ink2">
              {strings.train.change}
            </Text>
          </PressableScale>
        ) : null}
      </View>

      {running ? (
        <BentoTile
          tone="sessionTile"
          rows={2}
          clip
          breathe
          onPress={() => router.push('/train/workout')}
          accessibilityLabel={`${strings.train.resume}, ${runningName}`}
        >
          <View style={styles.inline}>
            <LiveDot />
            <Text variant="label" color="onSession2">
              {strings.train.resume}
            </Text>
          </View>
          <Poster word={runningName} max={POSTER} aside={ARROW + space.xs} color="onSession" />
          <View style={styles.corner}>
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
          clip
          breathe={!!day && !doneToday}
          onPress={() => begin(day?.id ?? null)}
          accessibilityLabel={`${strings.train.begin}, ${day?.name ?? strings.train.emptyWorkout}`}
        >
          <Text variant="label" color="onSession2">
            {day ? strings.train.meta(day.items.length, minutesOf(day)) : strings.train.begin}
          </Text>
          <Poster
            word={day?.name ?? strings.train.emptyWorkout}
            max={POSTER}
            aside={ARROW + space.xs}
            color="onSession"
          />
          <View style={styles.corner}>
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

      <WeekTrail days={trail} />
      <MuscleTile sets={doneSets} today={today} />

      <View style={styles.more}>
        <HairlineList>
          <Row
            title={strings.train.mySplit}
            trailing={
              // the user's own words: a long name must leave the title its room
              <Text variant="caption" color="ink2" numberOfLines={1} style={styles.split}>
                {splitName}
              </Text>
            }
            accessibilityLabel={`${strings.train.mySplit}, ${splitName}`}
            onPress={() => router.push('/train/split')}
          />
          <Row
            title={strings.train.history}
            trailing={prs ? strings.train.bestsMonth(prs) : undefined}
            onPress={() => router.push('/train/history')}
          />
          <Row
            title={strings.train.body}
            trailing={weight}
            onPress={() => router.push('/train/body')}
          />
          <Row title={strings.train.cardio} onPress={() => router.push('/train/cardio')} />
          <Row title={strings.train.library} onPress={() => router.push('/train/library')} />
        </HairlineList>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: space.xs,
    marginBottom: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  headline: { flex: 1 },
  change: { minHeight: 44, justifyContent: 'center', paddingLeft: space.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bottomRow: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  corner: { position: 'absolute', right: bento.pad, bottom: bento.pad },
  gap: { gap: space.xs },
  more: { marginTop: space.md },
  split: { flexShrink: 1, maxWidth: '60%' },
});
