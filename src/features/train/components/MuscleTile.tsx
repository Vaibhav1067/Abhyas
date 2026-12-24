import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Muscle } from '@/domain/exercises';
import { muscleHeat, restedGroups, type WorkedSet, workOf } from '@/domain/muscles';
import type { MuscleGroup } from '@/domain/templates';
import { strings } from '@/strings';
import { bento, space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Text } from '@/ui/Text';
import { addDays, type DayKey, daysBetween } from '@/utils/dates';

import { useNow } from '../useNow';
import { DotBody } from './DotBody';

const t = strings.train.muscles;
const FIGURE = 164;
/** a tapped muscle's week stays up this long */
const PICK_MS = 8000;

/** "Back, arms, core" */
const listed = (groups: readonly MuscleGroup[]) =>
  groups
    .map((g) => strings.groups[g])
    .map((name, i) => (i ? name.toLowerCase() : name))
    .join(', ');

/** What the last workouts left in every muscle, on a body that turns; and which are ready again. */
export function MuscleTile({ sets, today }: { sets: readonly WorkedSet[]; today: DayKey }) {
  const now = useNow(600_000);
  const heat = useMemo(() => muscleHeat(sets, now), [sets, now]);
  const { rested, warm } = restedGroups(heat);
  const [picked, setPicked] = useState<Muscle | null>(null);
  useEffect(() => {
    if (!picked) return;
    const over = setTimeout(() => setPicked(null), PICK_MS);
    return () => clearTimeout(over);
  }, [picked]);

  const names = !warm.length ? t.all : rested.length ? listed(rested) : t.none;
  const spoken = [`${t.rested}: ${names}`, ...(warm.length ? [t.warm(listed(warm))] : [])];
  const work = picked ? workOf(sets, picked, addDays(today, -6)) : null;
  const [label, big, small] =
    picked && work
      ? [
          t.week(strings.muscles[picked] ?? picked),
          work.own ? t.sets(work.own) : work.helped ? t.helped(work.helped) : t.nothing,
          work.last ? t.last(daysBetween(work.last, today)) : t.never,
        ]
      : // with no muscle worked lately a tap has nothing to tell
        [t.rested, names, warm.length ? t.hint : ''];
  return (
    <BentoTile tone="inkTile" rows={3} clip accessibilityLabel={spoken.join('. ')}>
      <View style={styles.words} pointerEvents="none">
        <Text variant="label" color="onInkTile">
          {label}
        </Text>
        <View style={styles.bottom}>
          <Text variant="title" color="onInkTile">
            {big}
          </Text>
          {small ? (
            <Text variant="caption" color="onInkTile" style={styles.small}>
              {small}
            </Text>
          ) : null}
        </View>
      </View>
      <DotBody heat={heat} picked={picked} onPick={setPicked} style={styles.figure} />
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  words: { flex: 1, marginRight: FIGURE - bento.pad },
  bottom: { marginTop: 'auto' },
  small: { marginTop: space.xxs },
  figure: { position: 'absolute', right: 0, top: 0, bottom: 0, width: FIGURE },
});
