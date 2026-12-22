import { Check } from 'phosphor-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SetType } from '@/domain/lifting';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';
import { useFocused } from '@/ui/useFocused';

import { clock, kg, useNow } from '../useNow';

export type SetRowSet = {
  setType: SetType;
  weightKg: number | null;
  addedOrAssistKg: number | null;
  reps: number | null;
  durationSec: number | null;
  rpe: number | null;
  completed: boolean;
  isPrWeight: boolean;
  isPrE1rm: boolean;
  isPrReps: boolean;
};

type Props = {
  /** "W", "1", "D", "F" */
  label: string;
  set: SetRowSet;
  /** exercise type: what the KG and REPS cells hold */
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
    <Text variant="verb" color="alertText" tabular style={styles.cell}>
      {clock(now - since)}
    </Text>
  );
}

function loadText(s: SetRowSet, type: string) {
  if (type === 'bodyweight_reps') {
    const a = s.addedOrAssistKg ?? 0;
    return a > 0 ? `+${kg(a)}` : a < 0 ? `−${kg(-a)}` : '–';
  }
  if (type === 'duration' || type === 'distance_duration') {
    return s.durationSec != null ? `${s.durationSec}${strings.workout.seconds}` : '–';
  }
  return kg(s.weightKg);
}

/** "set 2, 60 kg, 8 reps", "warm-up, 20 kg, 10 reps", "set 1, 45 seconds" for TalkBack. */
function spokenSet(label: string, s: SetRowSet, type: string) {
  const w = strings.workout;
  const name =
    s.setType === 'normal' ? w.setNumber(label) : w.setTypeNames[s.setType].toLowerCase();
  const timed = type === 'duration' || type === 'distance_duration';
  const load = loadText(s, type);
  const parts = timed
    ? [s.durationSec != null && w.spokenSeconds(s.durationSec)]
    : [load !== '–' && `${load} ${strings.units.kg}`, s.reps != null && w.spokenReps(s.reps)];
  return [name, ...parts].filter(Boolean).join(', ');
}

/** SET · PREVIOUS · KG · REPS · RPE · ✓ (spec §7.2.1 C). Tap a value to adjust it; ✓ logs the set. */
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
  const timed = type === 'duration' || type === 'distance_duration';
  const pr = done && (set.isPrWeight || set.isPrE1rm || set.isPrReps);
  // a set that was already done when the row appeared keeps its sticker; only a fresh tick slaps
  const [doneBefore] = useState(done);
  const spoken = spokenSet(label, set, type);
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
      <Text
        variant="caption"
        color={done ? 'onSession2' : 'ink2'}
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
        accessible={!!previous}
        accessibilityLabel={`${strings.workout.previous} ${previous}`}
        style={styles.prev}
      >
        {previous ?? '–'}
      </Text>
      <PressableScale
        onPress={onEdit}
        accessibilityLabel={strings.workout.editSet(spoken)}
        style={styles.values}
      >
        {timerStartedAt ? (
          <Running since={timerStartedAt} />
        ) : (
          <Text
            variant="verb"
            color={ink}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.cell}
          >
            {loadText(set, type)}
          </Text>
        )}
        <Text
          variant="verb"
          color={ink}
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.cell}
        >
          {timed ? '' : (set.reps ?? '–')}
        </Text>
        <Text variant="caption" color={done ? 'onSession2' : 'ink2'} tabular style={styles.rpe}>
          {set.rpe ?? '–'}
        </Text>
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
          tilt={-6}
          slap={!doneBefore}
          style={styles.sticker}
        />
      ) : null}
    </View>
  );
});

/** Column labels above the rows; widths match SetRow. Silent: each row speaks its own units. */
export function SetHeader({ timed }: { timed: boolean }) {
  const w = strings.workout;
  return (
    <View
      style={styles.header}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text
        variant="label"
        color="ink2"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.setCell}
      >
        {w.set}
      </Text>
      <Text variant="label" color="ink2" numberOfLines={1} adjustsFontSizeToFit style={styles.prev}>
        {w.previous}
      </Text>
      <View style={styles.values}>
        <Text variant="label" color="ink2" style={styles.cell}>
          {timed ? w.time : w.kg}
        </Text>
        <Text variant="label" color="ink2" style={styles.cell}>
          {timed ? '' : w.reps}
        </Text>
        <Text variant="label" color="ink2" style={styles.rpe}>
          {w.rpe}
        </Text>
      </View>
      <View style={styles.tickSpace} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xxs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xxs,
  },
  setCell: { width: 26, alignItems: 'center' },
  setButton: { minHeight: 44, justifyContent: 'center' },
  prev: { width: 78 },
  values: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  cell: { flex: 1, textAlign: 'center' },
  rpe: { width: 30, textAlign: 'center' },
  tick: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tickSpace: { width: 40 },
  sticker: { position: 'absolute', right: 46, top: -10 },
});
