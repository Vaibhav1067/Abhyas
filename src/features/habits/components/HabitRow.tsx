import { Check, Minus, Plus, Snowflake, Star } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { habitStats, habitStep, isDone, weekOf } from '@/domain/habits';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { amountText, progressText, streakText } from '../format';
import type { HabitRow as Habit } from '../repo';
import { HabitIcon } from './HabitIcon';

const s = strings.habits;
const DOT = 9;

/** Monday to Sunday: lit when done, a snowflake when frozen, today ringed. */
function WeekDots({ habit, today, frozen }: { habit: Habit; today: DayKey; frozen: Set<DayKey> }) {
  const { c } = useTheme();
  const days = weekOf(today);
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityRole="image"
      accessibilityLabel={s.weekLabel(days.filter((d) => isDone(habit, d)).length)}
    >
      {days.map((d) =>
        frozen.has(d) ? (
          <Snowflake key={d} size={DOT + 3} weight="bold" color={c.onTile} />
        ) : (
          <View
            key={d}
            style={[
              styles.dot,
              { backgroundColor: isDone(habit, d) ? c.onTile : c.dotOff },
              d === today && { borderWidth: 2, borderColor: c.alert },
            ]}
          />
        ),
      )}
    </View>
  );
}

type Props = {
  habit: Habit;
  today: DayKey;
  /** misses a month that don't end a streak */
  freezes: number;
  onOpen: () => void;
  /** adds this much to today; negative takes away */
  onStep: (by: number) => void;
};

/**
 * One habit due today: name, progress, streak and week dots, with a one-tap tick (yes/no) or
 * − / + (count, minutes) beside it. Ticking again, or −, undoes it.
 */
export function HabitRow({ habit, today, freezes, onOpen, onStep }: Props) {
  const { c } = useTheme();
  const { current, frozen, held } = habitStats(habit, today, freezes);
  const done = isDone(habit, today);
  const value = habit.values.get(today) ?? 0;
  const step = habitStep(habit);
  const plain = habit.type === 'yes_no';
  const hero = habit.isHabitOfWeek;
  const progress = progressText(habit, today);
  const streak = streakText(habit, current);
  const label = [
    habit.name,
    hero && s.ofTheWeek,
    progress,
    s.streakLabel(streak),
    held && s.heldShort,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={hero ? [styles.hero, { backgroundColor: c.habitTile }] : null}>
      {hero ? (
        <View style={styles.inline}>
          <Star size={12} weight="bold" color={c.onTile2} />
          <Text variant="label" color="onTile2">
            {s.ofTheWeek}
          </Text>
        </View>
      ) : null}
      <View style={styles.row}>
        <PressableScale haptic onPress={onOpen} accessibilityLabel={label} style={styles.main}>
          <HabitIcon icon={habit.icon} tone={habit.tone} onTile={hero} />
          <View style={styles.text}>
            <Text variant="body" color="onTile" numberOfLines={1}>
              {habit.name}
            </Text>
            <View style={styles.inline}>
              <Text variant="caption" color="onTile2" numberOfLines={1} style={styles.shrink}>
                {progress ? `${progress} · ${streak}` : streak}
              </Text>
              {held ? <Snowflake size={14} weight="bold" color={c.onTile} /> : null}
            </View>
            <WeekDots habit={habit} today={today} frozen={frozen} />
          </View>
        </PressableScale>
        {!plain && value > 0 ? (
          <PressableScale
            haptic
            hitSlop={{ top: 8, bottom: 8, left: 8 }}
            accessibilityLabel={s.minus(habit.name, amountText(habit, step))}
            onPress={() => onStep(-step)}
            style={[styles.minus, { borderColor: c.onTile2 }]}
          >
            <Minus size={16} weight="bold" color={c.onTile} />
          </PressableScale>
        ) : null}
        <PressableScale
          haptic
          disabled={done && !plain}
          accessibilityRole={plain ? 'checkbox' : 'button'}
          accessibilityState={plain ? { checked: done } : { disabled: done }}
          accessibilityLabel={
            plain
              ? s.tick(habit.name)
              : done
                ? s.done(habit.name)
                : s.plus(habit.name, amountText(habit, step))
          }
          onPress={() => onStep(plain && done ? -value : step)}
          style={[
            styles.tick,
            done ? { backgroundColor: c.onTile } : { borderWidth: 2, borderColor: c.onTile2 },
          ]}
        >
          {done ? (
            <Check size={22} weight="bold" color={hero ? c.habitTile : c.bg} />
          ) : plain ? null : (
            <Plus size={20} weight="bold" color={c.onTile} />
          )}
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: bento.pad,
    marginBottom: space.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 72 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1, gap: 3 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5, height: DOT + 4 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  tick: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  minus: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
