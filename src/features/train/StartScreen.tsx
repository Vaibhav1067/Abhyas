import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Effort, EFFORTS } from '@/domain/effort';
import { formatSet, setLoad } from '@/domain/lifting';
import { isDeloadWeek } from '@/domain/progress';
import { estimateMinutes } from '@/domain/templates';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import {
  type PlannedSet,
  type PreviewExercise,
  previewWorkout,
  startWorkout,
  useActivePlan,
  useActiveWorkout,
} from './repo';
import { kg } from './useNow';

const t = strings.start;

const isTimed = (type: string) => type === 'duration' || type === 'distance_duration';

/** What goes on the bar, or on the belt. Timed sets have no load to show. */
function loadText(s: PlannedSet, type: string): string {
  if (isTimed(type)) return '';
  if (type === 'bodyweight_reps') {
    const a = s.addedOrAssistKg ?? 0;
    if (!a) return strings.equipment.bodyweight ?? '';
    return `${a > 0 ? '+' : '−'}${strings.receipt.kg(kg(Math.abs(a)))}`;
  }
  return s.weightKg === null ? t.noWeight : strings.receipt.kg(kg(s.weightKg));
}

/** "4 × 8 · 60 kg", "3 × 45 s", or "4 sets · top 60 × 8" when the sets differ. */
function planLine({ sets, type }: PreviewExercise): string {
  const [first] = sets;
  if (!first) return '';
  const same = sets.every(
    (s) =>
      s.weightKg === first.weightKg &&
      s.reps === first.reps &&
      s.addedOrAssistKg === first.addedOrAssistKg &&
      s.durationSec === first.durationSec,
  );
  if (!same) {
    const full = sets.map((s) => ({ ...s, setType: 'normal' as const, completed: false }));
    const size = (s: (typeof full)[number]) =>
      isTimed(type) ? (s.durationSec ?? 0) : setLoad(s, type);
    const top = full.reduce((a, b) =>
      size(b) > size(a) || (size(b) === size(a) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a,
    );
    return strings.receipt.mixed(sets.length, formatSet(top, type));
  }
  const each = isTimed(type)
    ? first.durationSec
      ? strings.dayTemplate.restSec(first.durationSec)
      : strings.dayTemplate.repRange(null, null)
    : (first.reps ?? '–');
  return [`${sets.length} × ${each}`, loadText(first, type)].filter(Boolean).join(' · ');
}

/** Null when the DB can't be read: Begin still works, only the lines are missing. */
function readPreview(...args: Parameters<typeof previewWorkout>): PreviewExercise[] | null {
  try {
    return previewWorkout(...args);
  } catch (e) {
    // no alert here, unlike `attempt`: this runs while rendering
    console.warn('[train] preview failed', e);
    return null;
  }
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text variant="label" color="onSession2" numberOfLines={1}>
        {label}
      </Text>
      <DotNumber value={value} size={36} color="onSession" />
    </View>
  );
}

/** Before a split day's workout: what is in it, how hard to take it, and Begin. */
export function StartScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { dayId } = useLocalSearchParams<{ dayId?: string }>();
  const plan = useActivePlan();
  const { workout: running } = useActiveWorkout();
  const { overload } = useSettings().settings;
  const [effort, setEffort] = useState<Effort>('normal');
  const left = useRef(false);

  const day = plan.days.find((d) => d.id === dayId);
  const items = day?.items;
  const deload = isDeloadWeek(
    plan.program?.startedDay ?? null,
    plan.program?.deloadEveryWeeks ?? null,
    today,
  );
  const prefs = useMemo(() => ({ overload, deload, effort }), [overload, deload, effort]);
  // `items` is a new array whenever the day's template changes, which is what re-reads the preview
  const preview = useMemo(
    () => (dayId && items?.length ? readPreview(dayId, prefs) : []),
    [dayId, items, prefs],
  );

  /** Once only: a double tap, or the live query seeing the new workout, must not open it twice. */
  const openWorkout = useCallback(() => {
    if (left.current) return;
    left.current = true;
    router.replace('/train/workout');
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (running) openWorkout();
    }, [running, openWorkout]),
  );

  const begin = () => {
    if (left.current || !dayId) return;
    if (attempt(() => startWorkout(dayId, prefs))) openWorkout();
  };

  const fill = [styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }];
  if (!plan.loaded) return <View style={fill} />;
  if (!day || !items) {
    return (
      <View style={[fill, styles.side]}>
        <BackHeader title={strings.train.begin} />
        <EmptyState note={t.gone} onPress={() => router.back()} />
      </View>
    );
  }

  const sets = preview
    ? preview.map((e) => ({ sets: e.sets.length, restSec: e.restSec }))
    : items.map((i) => ({ sets: i.targetSets, restSec: i.restSec }));
  const minutes = estimateMinutes(sets);
  const setCount = sets.reduce((n, e) => n + e.sets, 0);
  const empty = items.length === 0;

  return (
    <View style={fill}>
      <FlatList
        data={preview ?? []}
        keyExtractor={(e, i) => `${i}-${e.exerciseId}`}
        contentContainerStyle={[styles.side, styles.list]}
        ItemSeparatorComponent={Separator}
        renderItem={({ item }) => (
          <Row
            title={item.name}
            subtitle={[
              item.supersetGroup !== null && strings.dayTemplate.supersetLabel(item.supersetGroup),
              planLine(item),
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        )}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={day.name} />
            {empty ? (
              <EmptyState
                note={t.empty}
                onPress={() => router.push({ pathname: '/train/day', params: { id: day.id } })}
              />
            ) : (
              <>
                <BentoTile
                  tone="sessionTile"
                  accessibilityLabel={`${strings.train.meta(items.length, minutes)}, ${strings.receipt.sets} ${setCount}`}
                >
                  <View style={styles.stats}>
                    <Stat label={t.exercises} value={items.length} />
                    <Stat label={strings.receipt.sets} value={setCount} />
                    <Stat label={strings.receipt.minutes} value={minutes} />
                  </View>
                </BentoTile>
                {deload ? (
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
                ) : (
                  <View style={styles.effort}>
                    <Text variant="label" color="ink2">
                      {t.effort}
                    </Text>
                    <Segmented
                      options={EFFORTS}
                      value={effort}
                      onChange={setEffort}
                      labels={t.efforts}
                      accessibilityLabel={t.effort}
                    />
                    <Text variant="caption" color="ink2" accessibilityLiveRegion="polite">
                      {t.effortNotes[effort]}
                    </Text>
                  </View>
                )}
                <Text
                  variant="label"
                  color="ink2"
                  style={styles.section}
                  accessibilityRole="header"
                >
                  {t.exercises}
                </Text>
              </>
            )}
          </View>
        }
      />
      <View
        style={[styles.side, { paddingTop: space.xs, paddingBottom: insets.bottom + space.sm }]}
      >
        <Button label={empty ? t.beginEmpty : t.begin} tone="cta" onTone="onCta" onPress={begin} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  side: { paddingHorizontal: bento.side },
  list: { paddingBottom: space.md },
  top: { gap: bento.gap },
  stats: { flexDirection: 'row', gap: space.xs },
  stat: { flex: 1 },
  effort: { gap: space.xs, marginTop: space.xs },
  section: { marginTop: space.sm },
});
