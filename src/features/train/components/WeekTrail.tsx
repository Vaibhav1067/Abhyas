import { Check } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import type { TrailDay } from '@/domain/weekTrail';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { LiveDot } from '@/ui/LiveDot';
import { Text } from '@/ui/Text';

const NODE = 28;
const REST = 8;
/** air between a node and its link */
const AIR = 3;

/** Today is always ringed, so its rest day is as wide as a session. */
const radius = (d: TrailDay) => (d.state === 'rest' && !d.today ? REST : NODE) / 2;

/** Monday to Sunday as stops on a trail: solid behind you, dotted ahead, a dot for a day of rest. */
export function WeekTrail({ days }: { days: readonly TrailDay[] }) {
  const { c } = useTheme();
  return (
    <View style={styles.row}>
      {days.map((d, i) => {
        const next = days[i + 1];
        const done = d.state === 'done';
        const rest = d.state === 'rest';
        const weekday = strings.split.weekdays[i];
        return (
          <View
            key={d.date}
            accessible
            accessibilityLabel={strings.train.weekDayLabel(weekday, d.name, done, d.today)}
            style={styles.day}
          >
            <View style={styles.stop}>
              {next ? (
                <View
                  style={[
                    styles.link,
                    { paddingLeft: radius(d) + AIR, paddingRight: radius(next) + AIR },
                  ]}
                >
                  <Svg height={4} width="100%">
                    <Line
                      x1={2}
                      y1={2}
                      x2="100%"
                      y2={2}
                      stroke={d.linked ? c.ink : c.ink2}
                      strokeWidth={d.linked ? 4 : 3}
                      strokeLinecap={d.linked ? 'butt' : 'round'}
                      strokeDasharray={d.linked ? undefined : '0.1 6'}
                    />
                  </Svg>
                </View>
              ) : null}
              {rest && !d.today ? (
                <View style={[styles.rest, { backgroundColor: c.ink2 }]} />
              ) : (
                <View
                  style={[
                    styles.node,
                    done && { backgroundColor: c.sessionTile },
                    !done && { borderWidth: 2, borderColor: c.ink2 },
                    d.today && { borderWidth: 3, borderColor: c.ink },
                  ]}
                >
                  {done ? (
                    <Check size={14} weight="bold" color={c.onSession} />
                  ) : d.today ? (
                    <LiveDot />
                  ) : null}
                </View>
              )}
              {/* the tick has the middle, so today's dot sits above the ring */}
              {done && d.today ? (
                <View style={[styles.badge, { backgroundColor: c.bg }]}>
                  <LiveDot />
                </View>
              ) : null}
            </View>
            {/* seven columns can't grow with the font: TalkBack reads the full label */}
            <Text variant="label" color={d.today ? 'ink' : 'ink2'} maxFontSizeMultiplier={1}>
              {weekday}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingVertical: space.md },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  stop: { alignSelf: 'stretch', height: NODE, alignItems: 'center', justifyContent: 'center' },
  // from the middle of this column to the middle of the next
  link: { position: 'absolute', left: '50%', width: '100%', top: NODE / 2 - 2 },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rest: { width: REST, height: REST, borderRadius: REST / 2 },
  badge: {
    position: 'absolute',
    top: -4,
    left: '50%',
    marginLeft: 6,
    padding: 2,
    borderRadius: 5,
  },
});
