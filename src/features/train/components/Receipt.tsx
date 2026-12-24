import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';

import { APP_NAME } from '@/config/app';
import { type ReceiptLine, receiptTotals } from '@/domain/receipt';
import { formatMinutes } from '@/domain/settings';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { Spoken } from '@/ui/spoken';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';
import { dayKey, isoWeekday } from '@/utils/dates';

import { kg } from '../useNow';

/** The printer: the paper comes out of the middle of a bar a little wider than itself. */
const SLOT = 20;
const INSET = 10;
/** Paper that stays inside the slot, so the last spring never shows a gap above it. */
const TUCK = 16;

/** Wait for the screen's own transition, then feed one step at a time: move, pause, move. */
const START_MS = 350;
const STEP_MS = 95;
const MOVE_MS = 60;
/** Between one sticker and the next. */
const SLAP_MS = 220;
/** Far above the slot, until the paper has been laid out and its height is known. */
const UNPRINTED = -10_000;

/** A step per line plus the header and totals; long receipts take bigger steps, not longer. */
const feedSteps = (lines: number) => Math.min(16, Math.max(8, lines + 6));

const TEETH = 40;
const TORN = `M0 0H${TEETH * 10}${Array.from(
  { length: TEETH },
  (_, i) => `L${(TEETH - i) * 10 - 5} 10L${(TEETH - i - 1) * 10} 0`,
).join('')}Z`;

const r = strings.receipt;

const clockTime = (ms: number) => {
  const d = new Date(ms);
  return formatMinutes(d.getHours() * 60 + d.getMinutes());
};

/** "Tue 22 Dec 2026": a receipt keeps its date, so never "Today". */
const printedDate = (ms: number) => {
  const d = new Date(ms);
  const weekday = strings.split.weekdays[isoWeekday(dayKey(ms)) - 1];
  return `${weekday} ${d.getDate()} ${strings.fuel.months[d.getMonth()]} ${d.getFullYear()}`;
};

function Rule() {
  const { c } = useTheme();
  return (
    <Svg height={2} width="100%" style={styles.rule}>
      <Line
        x1="0"
        y1="1"
        x2="100%"
        y2="1"
        stroke={c.onReceipt2}
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
    </Svg>
  );
}

/** One stop for TalkBack: `label` says everything inside. */
function Spot({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessible accessibilityLabel={label}>
      <Spoken value>{children}</Spoken>
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <Spot label={`${label}, ${value}`}>
      <View style={styles.meta}>
        <Text variant="caption" color="onReceipt2">
          {label}
        </Text>
        <Text variant="caption" color="onReceipt" tabular style={styles.metaValue}>
          {value}
        </Text>
      </View>
    </Spot>
  );
}

type Props = {
  /** the split day, or null for an empty workout */
  dayName: string | null;
  startedAt: number;
  endedAt: number;
  minutes: number;
  volumeKg: number;
  lines: readonly ReceiptLine[];
  /** feed it out of the printer on arrival; read once, so later saves never print it again */
  print: boolean;
};

/** The reward at the end of a workout: a till receipt that feeds out of a dark printer slot. */
export function Receipt({
  dayName,
  startedAt,
  endedAt,
  minutes,
  volumeKg,
  lines,
  print: printIt,
}: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [print] = useState(printIt && !reduceMotion);
  const [steps] = useState(() => feedSteps(lines.length));
  const y = useSharedValue(print ? UNPRINTED : 0);
  const started = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  function feed(e: LayoutChangeEvent) {
    if (!print || started.current) return;
    started.current = true;
    const { height } = e.nativeEvent.layout;
    const at = (step: number) => -height * (1 - step / steps);
    y.set(
      withDelay(
        START_MS,
        withSequence(
          withTiming(at(0), { duration: 0 }),
          ...Array.from({ length: steps - 1 }, (_, i) =>
            withDelay(STEP_MS - MOVE_MS, withTiming(at(i + 1), { duration: MOVE_MS })),
          ),
          withDelay(STEP_MS - MOVE_MS, withSpring(0, motion.spring)),
        ),
      ),
    );
    for (let i = 1; i <= steps; i++) {
      timers.current.push(
        setTimeout(i < steps ? haptics.selection : haptics.tap, START_MS + i * STEP_MS),
      );
    }
  }
  const paper = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  const { sets, muscles } = receiptTotals(lines);
  const title = dayName ?? r.emptyWorkout;
  const date = printedDate(startedAt);
  const times = `${clockTime(startedAt)} – ${clockTime(endedAt)}`;
  // no load moved (bodyweight, planks): the sets are the total, never "0 kg"
  const total =
    volumeKg > 0
      ? { label: r.total, value: kg(volumeKg), spoken: r.kg(kg(volumeKg)), unit: strings.units.kg }
      : sets > 0
        ? { label: r.sets, value: String(sets), spoken: String(sets), unit: null }
        : null;
  const slapFrom = print ? START_MS + steps * STEP_MS + 200 : 400;
  const records = lines.filter((l) => l.isPr).map((l) => l.id);

  return (
    <View>
      <View style={[styles.slot, { backgroundColor: c.inkTile }]} />
      <View style={styles.window}>
        <Animated.View testID="receipt-paper" onLayout={feed} style={paper}>
          <View style={[styles.paper, { backgroundColor: c.receipt }]}>
            <Spot label={[r.label, APP_NAME, title, date, times].join(', ')}>
              <Text variant="title" color="onReceipt" style={styles.center}>
                {APP_NAME}
              </Text>
              <Text variant="body" color="onReceipt" style={styles.center}>
                {title}
              </Text>
              <View style={[styles.meta, styles.when]}>
                <Text variant="caption" color="onReceipt2" tabular>
                  {date}
                </Text>
                <Text variant="caption" color="onReceipt2" tabular>
                  {times}
                </Text>
              </View>
            </Spot>
            <Rule />
            {lines.length ? (
              <View style={styles.lines}>
                {lines.map((l) => (
                  <Spot
                    key={l.id}
                    label={[
                      l.name,
                      l.detail,
                      l.volumeKg !== null && r.kg(kg(l.volumeKg)),
                      l.isPr && strings.stickers.newBest,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  >
                    <View style={styles.line}>
                      <View style={styles.what}>
                        <Text variant="body" color="onReceipt">
                          {l.name}
                        </Text>
                        {l.detail ? (
                          <Text variant="caption" color="onReceipt2" tabular>
                            {l.detail}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.right}>
                        {l.volumeKg !== null ? (
                          <Text variant="body" color="onReceipt" tabular>
                            {r.kg(kg(l.volumeKg))}
                          </Text>
                        ) : null}
                        {l.isPr ? (
                          <Sticker
                            label={strings.stickers.newBest}
                            tilt={-6}
                            slap={printIt}
                            delay={slapFrom + records.indexOf(l.id) * SLAP_MS}
                            style={styles.sticker}
                          />
                        ) : null}
                      </View>
                    </View>
                  </Spot>
                ))}
              </View>
            ) : (
              <Text variant="body" color="onReceipt" style={styles.center}>
                {r.nothing}
              </Text>
            )}
            <Rule />
            {total ? (
              <>
                <Spot label={`${total.label}, ${total.spoken}`}>
                  <View style={styles.total}>
                    <Text variant="verb" color="onReceipt">
                      {total.label}
                    </Text>
                    <View style={styles.amount}>
                      <DotNumber value={total.value} size={44} color="onReceipt" />
                      {total.unit ? (
                        <Text variant="verb" color="onReceipt" style={styles.unit}>
                          {total.unit}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </Spot>
                <Rule />
              </>
            ) : null}
            <Meta label={r.minutes} value={String(minutes)} />
            {volumeKg > 0 && sets > 0 ? <Meta label={r.sets} value={String(sets)} /> : null}
            {muscles.length ? (
              <Meta
                label={r.muscles}
                value={muscles.map((m) => strings.muscles[m] ?? m).join(' · ')}
              />
            ) : null}
            <Text variant="caption" color="onReceipt2" style={[styles.center, styles.signOff]}>
              {r.signOff}
            </Text>
          </View>
          {/* stretched to the paper's width, so it needs no measuring */}
          <Svg
            height={9}
            width="100%"
            viewBox={`0 0 ${TEETH * 10} 10`}
            preserveAspectRatio="none"
            style={styles.torn}
          >
            <Path d={TORN} fill={c.receipt} />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { height: SLOT, borderRadius: SLOT / 2 },
  // starts at the slit in the middle of the slot and hides whatever is still inside the printer;
  // full width, so a sticker can hang over the paper's edge
  window: { marginTop: -SLOT / 2, overflow: 'hidden', paddingHorizontal: INSET },
  paper: {
    marginTop: -TUCK,
    paddingTop: TUCK + space.lg,
    paddingBottom: space.md,
    paddingHorizontal: space.md,
  },
  // over the paper by a pixel: no seam where the two meet
  torn: { marginTop: -1 },
  center: { textAlign: 'center' },
  when: { marginTop: space.sm },
  rule: { marginVertical: space.sm },
  lines: { gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  what: { flex: 1, gap: 1 },
  right: { alignItems: 'flex-end', gap: space.xxs },
  // past the padding and a little over the edge of the paper
  sticker: { alignSelf: 'flex-end', marginRight: -(space.md + 4) },
  // wraps: a five-figure total at the largest font size takes the line under its label
  total: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.sm,
  },
  amount: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxs, marginLeft: 'auto' },
  // the dot digits sit higher in their box than text does: this lines the two up
  unit: { marginBottom: 7 },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space.md,
  },
  metaValue: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
  signOff: { marginTop: space.lg },
});
