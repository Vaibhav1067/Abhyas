import { CaretLeft, CaretRight } from 'phosphor-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import {
  type CalendarData,
  foldAt,
  LET_GO,
  type MonthCount,
  monthOf,
  mountedSheets,
} from '@/domain/calendar';
import type { TaskRow } from '@/features/tasks/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { PressableScale } from '@/ui/PressableScale';
import { Spoken } from '@/ui/spoken';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { monthName } from '../format';
import { page } from '../look';
import { LIFT, type useTurn } from '../useTurn';
import { Pad, Wire } from './Binding';
import { MonthPage } from './MonthPage';
import { PageRoll } from './PageRoll';

const s = strings.plan;
/** The neighbouring pages are built once the screen has settled: opening the tab waits for one. */
const NEIGHBOURS_AFTER_MS = 350;

/** The big number and what it counts, with the way to other months beside it. */
export function MonthHeader({
  count,
  turn,
  today,
}: {
  count: MonthCount;
  turn: ReturnType<typeof useTurn>;
  today: DayKey;
}) {
  const { month } = turn;
  const thisMonth = monthOf(today);
  const words = s.count[count.kind](count.n);
  const name = monthName(month, thisMonth);
  return (
    <View style={styles.header}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${count.n} ${words} ${name}`}
        style={styles.count}
      >
        <Spoken value>
          <DotNumber value={count.n} size={64} />
          <View style={styles.words}>
            <Text numberOfLines={1}>{words}</Text>
            {/* a long month beside a two-digit number gives way before the arrows do */}
            <Text variant="title" numberOfLines={1} adjustsFontSizeToFit>
              {name}
              <Text variant="title" color="accent">
                .
              </Text>
            </Text>
          </View>
        </Spoken>
      </View>
      <View>
        <View style={styles.back}>
          {month === thisMonth ? null : (
            <PressableScale
              haptic
              hitSlop={{ top: 18, bottom: 2, left: 24, right: 24 }}
              accessibilityLabel={s.backToToday}
              onPress={() => turn.go(thisMonth)}
            >
              <Text variant="caption">{strings.tasks.today}</Text>
            </PressableScale>
          )}
        </View>
        <View style={styles.carets}>
          <Caret by={-1} onPress={turn.step} />
          <Caret by={1} onPress={turn.step} />
        </View>
      </View>
    </View>
  );
}

function Caret({ by, onPress }: { by: -1 | 1; onPress: (by: number) => void }) {
  const { c } = useTheme();
  const Glyph = by === 1 ? CaretRight : CaretLeft;
  return (
    <PressableScale
      haptic
      accessibilityLabel={by === 1 ? strings.habits.nextMonth : strings.habits.prevMonth}
      onPress={() => onPress(by)}
      style={styles.caret}
    >
      <Glyph size={22} weight="bold" color={c.ink} />
    </PressableScale>
  );
}

/**
 * A page on the ring, cut at its fold: the window slides up while the page inside is held still
 * against it, so a turn is transforms only. Unseen pages aren't drawn.
 */
function Sheet({
  at,
  pos,
  shown,
  children,
}: {
  at: number;
  pos: SharedValue<number>;
  shown: boolean;
  children: ReactNode;
}) {
  const cut = useAnimatedStyle(() => {
    const p = pos.get() - at;
    const up = page.height - foldAt(Math.max(0, Math.min(1, p)), page.height, LIFT);
    return { opacity: p > -1 && p < LET_GO ? 1 : 0, transform: [{ translateY: -up }] };
  });
  const still = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, pos.get() - at));
    return { transform: [{ translateY: page.height - foldAt(p, page.height, LIFT) }] };
  });
  return (
    <Animated.View
      pointerEvents={shown ? 'auto' : 'none'}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!shown}
      style={[styles.sheet, cut]}
    >
      <Animated.View style={still}>{children}</Animated.View>
    </Animated.View>
  );
}

/** The calendar on its wire. Swipe sideways, or use the header's arrows, to turn the page. */
export function Calendar({
  data,
  today,
  selected,
  onSelect,
  turn,
  width,
  onWidth,
}: {
  data: CalendarData<TaskRow> | null;
  today: DayKey;
  selected: DayKey;
  onSelect: (day: DayKey) => void;
  turn: ReturnType<typeof useTurn>;
  width: number;
  onWidth: (width: number) => void;
}) {
  const { sheets, pos } = turn;
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), NEIGHBOURS_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  const mounted = mountedSheets(sheets).filter((x) => settled || x.at in sheets.months);
  return (
    <GestureDetector gesture={turn.swipe}>
      <View style={styles.stage} onLayout={(e) => onWidth(e.nativeEvent.layout.width)}>
        <Pad />
        {mounted.map(({ at, month }) => (
          <Sheet key={`${at} ${month}`} at={at} pos={pos} shown={at === sheets.at}>
            <MonthPage
              month={month}
              data={data}
              today={today}
              selected={monthOf(selected) === month ? selected : null}
              onSelect={onSelect}
            />
          </Sheet>
        ))}
        <Wire />
        {width ? <PageRoll pos={pos} width={width} /> : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, marginTop: space.xs },
  count: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  words: { flexShrink: 1 },
  back: { height: 24, alignItems: 'center', justifyContent: 'center' },
  carets: { flexDirection: 'row' },
  caret: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // room for the wire above and the pad's edges below
  stage: { height: page.height + 10, marginTop: space.md },
  sheet: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: page.height,
    overflow: 'hidden',
  },
});
