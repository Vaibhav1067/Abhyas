import { Check } from 'phosphor-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatSet, type SetLike } from '@/domain/lifting';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';
import { useFocused } from '@/ui/useFocused';

import { clock, kg, useNow } from '../useNow';

export type SetRowSet = SetLike & {
  durationSec: number | null;
  rpe: number | null;
  isPrWeight: boolean;
  isPrE1rm: boolean;
  isPrReps: boolean;
};

type Props = {
  /** "W", "1", "D", "F" */
  label: string;
  set: SetRowSet;
  /** exercise type: which numbers it has */
  type: string;
  /** last time at this place, e.g. "60 × 10" */
  previous: string | null;
  onTick: () => void;
  onEdit: () => void;
  onCycleType: () => void;
  /** a stopwatch running on this set: its start instant */
  timerStartedAt?: number | null;
};

function Running({ since }: { since: number }) {
  const now = useNow(1000, useFocused());
  return (
    <Text variant="verb" color="alertText" tabular>
      {clock(now - since)}
    </Text>
  );
}

const isTimed = (type: string) => type === 'duration' || type === 'distance_duration';

/** The weight with its unit; '' for none. */
function loadText(s: SetRowSet, type: string) {
  const { kg: unit } = strings.units;
  if (type !== 'bodyweight_reps') return s.weightKg == null ? '' : `${kg(s.weightKg)} ${unit}`;
  const a = s.addedOrAssistKg ?? 0;
  return a ? `${a > 0 ? '+' : '−'}${kg(Math.abs(a))} ${unit}` : '';
}

/** "62.5 kg × 8", "+5 kg × 8", "8 reps", "45 s"; a dash with no numbers yet. */
function setText(s: SetRowSet, type: string) {
  if (isTimed(type)) return formatSet(s, type);
  const load = loadText(s, type);
  const reps = s.reps == null ? '' : load ? String(s.reps) : strings.workout.spokenReps(s.reps);
  return [load, reps].filter(Boolean).join(' × ') || '–';
}

/** "set 2, 60 kg, 8 reps", "warm-up, 20 kg, 10 reps", "set 1, 45 seconds" for TalkBack. */
function spokenSet(label: string, s: SetRowSet, type: string) {
  const w = strings.workout;
  const name =
    s.setType === 'normal' ? w.setNumber(label) : w.setTypeNames[s.setType].toLowerCase();
  const parts = isTimed(type)
    ? [s.durationSec != null && w.spokenSeconds(s.durationSec)]
    : [loadText(s, type), s.reps != null && w.spokenReps(s.reps)];
  return [name, ...parts].filter(Boolean).join(', ');
}

/**
 * One set as you would write it down: "1  62.5 kg × 8", and ✓ to log it. Tap the numbers to change
 * them. RPE shows once it is given; last time's numbers only while they differ from these.
 */
export const SetRow = memo(function SetRow({
  label,
  set,
  type,
  previous,
  onTick,
  onEdit,
  onCycleType,
  timerStartedAt,
}: Props) {
  const { c } = useTheme();
  const done = set.completed;
  const ink = done ? 'onSession' : 'ink';
  const pr = done && (set.isPrWeight || set.isPrE1rm || set.isPrReps);
  // a set that was already done when the row appeared keeps its sticker; only a fresh tick slaps
  const [doneBefore] = useState(done);
  const spoken = spokenSet(label, set, type);
  const last = previous && !done && previous !== formatSet(set, type) ? previous : null;
  return (
    <View style={[styles.row, done && { backgroundColor: c.sessionTile }]}>
      <PressableScale
        hitSlop={10}
        onPress={onCycleType}
        accessibilityLabel={`${strings.workout.set} ${label || '·'}, ${strings.workout.setTypeNames[set.setType]}`}
        accessibilityHint={strings.workout.changeType}
        style={[styles.setCell, styles.setButton]}
      >
        <Text variant="verb" color={set.setType === 'normal' ? ink : 'alertText'} tabular>
          {label}
        </Text>
      </PressableScale>
      <PressableScale
        onPress={onEdit}
        accessibilityLabel={[strings.workout.editSet(spoken), last && strings.workout.last(last)]
          .filter(Boolean)
          .join(', ')}
        style={styles.values}
      >
        {timerStartedAt ? (
          <Running since={timerStartedAt} />
        ) : (
          <Text variant="verb" color={ink} tabular numberOfLines={1}>
            {setText(set, type)}
          </Text>
        )}
        {set.rpe === null ? null : (
          <Text variant="caption" color={done ? 'onSession2' : 'ink2'} tabular>
            {`${strings.workout.rpe} ${set.rpe}`}
          </Text>
        )}
        {last ? (
          <Text variant="caption" color="ink2" tabular numberOfLines={1} style={styles.last}>
            {strings.workout.last(last)}
          </Text>
        ) : null}
      </PressableScale>
      <PressableScale
        haptic
        hitSlop={6}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? strings.workout.untick(spoken) : strings.workout.tick(spoken)}
        onPress={onTick}
        style={[styles.tick, { backgroundColor: done ? c.cta : c.dotOff }]}
      >
        <Check size={20} weight="bold" color={done ? c.onCta : c.ink2} />
      </PressableScale>
      {pr ? (
        <Sticker
          label={strings.stickers.newBest}
          feel="record"
          tilt={-6}
          slap={!doneBefore}
          style={styles.sticker}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xxs,
  },
  setCell: { width: 26, alignItems: 'center' },
  setButton: { minHeight: 44, justifyContent: 'center' },
  values: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 48,
  },
  last: { flex: 1, textAlign: 'right' },
  tick: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sticker: { position: 'absolute', right: 46, top: -10 },
});
