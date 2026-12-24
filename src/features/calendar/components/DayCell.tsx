import { FlagBanner } from 'phosphor-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DayMark } from '@/domain/calendar';
import type { TaskRow } from '@/features/tasks/repo';
import { toneOf } from '@/features/tasks/format';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { LiveDot } from '@/ui/LiveDot';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { dayText } from '../format';
import { CATEGORY_ICONS, WEEK } from '../look';
import { DayBento, LiveBento } from './DayBento';

const BENTO = 26;
/** a full day is a size up, so it stands out before you read it */
const FULL_BENTO = 31;
const STICKER = 31;

const number = (day: DayKey) => String(Number(day.slice(8)));

/** An exam or deadline: an ink sticker with its category's icon and a dot in its colour. */
function DaySticker({ task }: { task: TaskRow }) {
  const { c } = useTheme();
  const Glyph = CATEGORY_ICONS[task.categoryId ?? ''] ?? FlagBanner;
  const tone = toneOf(task.category);
  return (
    <View style={[styles.sticker, { backgroundColor: c.cutout }]}>
      <Glyph size={18} weight="bold" color={c.onCutout} />
      {tone ? (
        <View style={[styles.dot, { backgroundColor: c[tone], borderColor: c.tile }]} />
      ) : null}
    </View>
  );
}

type Props = {
  day: DayKey;
  /** missing while loading */
  mark: DayMark<TaskRow> | undefined;
  today: DayKey;
  selected: boolean;
  onSelect: (day: DayKey) => void;
};

/**
 * One day of the shown month. Behind you: what it was made of. Ahead: what is due, and a quiet dash
 * where a workout is planned. Its text doesn't grow with the font (TalkBack reads the full label).
 */
export const DayCell = memo(function DayCell({ day, mark, today, selected, onSelect }: Props) {
  const { c } = useTheme();
  const isToday = day === today;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dayText(day, mark, today)}
      accessibilityState={{ selected }}
      onPress={() => {
        haptics.selection();
        onSelect(day);
      }}
      style={styles.cell}
    >
      {selected && !isToday ? <View style={[styles.patch, { backgroundColor: c.bg }]} /> : null}
      {isToday ? (
        <View
          style={[styles.patch, styles.today, { backgroundColor: c.inkTile, borderColor: c.ink }]}
        >
          {mark && Object.keys(mark.parts).length ? (
            <>
              <LiveBento parts={mark.parts} full={mark.full} size={BENTO} />
              <Text
                variant="label"
                color="onInkTile"
                maxFontSizeMultiplier={1}
                style={styles.small}
              >
                {number(day)}
              </Text>
            </>
          ) : (
            <Text variant="verb" color="onInkTile" maxFontSizeMultiplier={1}>
              {number(day)}
            </Text>
          )}
          <View style={[styles.live, { backgroundColor: c.tile }]}>
            <LiveDot />
          </View>
        </View>
      ) : mark?.some || mark?.sticker ? (
        <>
          <View style={styles.figure}>
            {mark.sticker ? (
              <DaySticker task={mark.sticker} />
            ) : (
              <DayBento parts={mark.parts} size={mark.full ? FULL_BENTO : BENTO} />
            )}
          </View>
          <Text
            variant="label"
            color={mark.full || mark.sticker ? 'ink' : 'ink2'}
            maxFontSizeMultiplier={1}
            style={styles.small}
          >
            {number(day)}
          </Text>
        </>
      ) : (
        <>
          <View style={styles.figure}>
            <Text color={day < today ? 'ink2' : 'ink'} maxFontSizeMultiplier={1}>
              {number(day)}
            </Text>
          </View>
          <View style={styles.marks}>
            {mark?.planned ? (
              <View style={[styles.planned, { backgroundColor: c.session }]} />
            ) : null}
            {mark?.due ? <View style={[styles.due, { backgroundColor: c.ink }]} /> : null}
          </View>
        </>
      )}
    </Pressable>
  );
});

/** A day of the month before or after: there to fill the week. */
export function FaintDay({ day, onSelect }: { day: DayKey; onSelect: (day: DayKey) => void }) {
  return (
    <Pressable
      // the month buttons get there too, and a page reads better without them
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onPress={() => {
        haptics.selection();
        onSelect(day);
      }}
      style={styles.cell}
    >
      <View style={styles.figure}>
        <Text color="ink2" maxFontSizeMultiplier={1} style={styles.faint}>
          {number(day)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: { flex: 1, height: WEEK, alignItems: 'center' },
  patch: {
    position: 'absolute',
    top: 1,
    width: 42,
    height: WEEK - 2,
    borderRadius: 13,
    borderCurve: 'continuous',
  },
  today: { alignItems: 'center', justifyContent: 'center', gap: 1, borderWidth: 2 },
  live: { position: 'absolute', top: -4, right: -4, padding: 2, borderRadius: 5 },
  figure: { height: 32, marginTop: 3, alignItems: 'center', justifyContent: 'center' },
  // sits under a figure, so it needs no room of its own above
  small: { letterSpacing: 0, lineHeight: 12, fontVariant: ['tabular-nums'] },
  faint: { opacity: 0.4 },
  sticker: {
    width: STICKER,
    height: STICKER,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-7deg' }],
  },
  dot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 5 },
  planned: { width: 10, height: 4, borderRadius: 2, opacity: 0.5 },
  due: { width: 5, height: 5, borderRadius: 3 },
});
