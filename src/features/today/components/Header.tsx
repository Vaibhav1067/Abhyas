import { router } from 'expo-router';
import { ChartBar, GearSix } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { APP_NAME, APP_NAME_DEVANAGARI } from '@/config/app';
import { greetingFor } from '@/domain/today';
import type { Weather } from '@/services/weatherService';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { font, space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { LiveDot } from '@/ui/LiveDot';
import { PressableScale } from '@/ui/PressableScale';
import { Headline, Text } from '@/ui/Text';
import { type DayKey, isoWeekday, parseDay } from '@/utils/dates';

const t = strings.today;

type Props = {
  today: DayKey;
  now: number;
  name: string | null;
  weather: Weather | null;
  /** 0–100, or null while there is nothing to score */
  score: number | null;
  /** days since the app was set up, from 1; null while loading */
  dayNumber: number | null;
  /** '' while loading */
  brief: string;
};

/** Wordmark, Day Score and settings; the greeting; "Today." with the date; then the brief. */
export function Header({ today, now, name, weather, score, dayNumber, brief }: Props) {
  const { c } = useTheme();
  const d = parseDay(today);
  const date = `${strings.split.weekdays[isoWeekday(today) - 1]} ${d.getDate()} ${strings.fuel.months[d.getMonth()]}`;
  const hello = [t.greeting[greetingFor(new Date(now).getHours())], name]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <Text style={[styles.wordmark, { color: c.ink2 }]} accessibilityLabel={APP_NAME}>
          {APP_NAME_DEVANAGARI}
        </Text>
        <View style={styles.actions}>
          <PressableScale
            haptic
            hitSlop={12}
            accessibilityLabel={score === null ? t.insights : t.dayScoreLabel(score)}
            onPress={() => router.push('/insights')}
            style={styles.score}
          >
            {score === null ? (
              <ChartBar size={22} weight="bold" color={c.ink} />
            ) : (
              <>
                <Text variant="label" color="ink2">
                  {t.dayScore}
                </Text>
                <DotNumber value={score} size={26} />
              </>
            )}
          </PressableScale>
          <PressableScale
            hitSlop={12}
            accessibilityLabel={t.settings}
            onPress={() => router.push('/settings')}
          >
            <GearSix size={22} weight="bold" color={c.ink} />
          </PressableScale>
        </View>
      </View>
      <Text variant="label" color="ink2" numberOfLines={1} style={styles.greeting}>
        {weather ? `${hello} · ${strings.weather.now(weather.tempC, weather.place)}` : hello}
      </Text>
      <View style={styles.titleRow}>
        <Headline>{t.title}</Headline>
        <View style={styles.dateBlock}>
          <Text variant="label" color="ink2">
            {date}
          </Text>
          {dayNumber === null ? null : (
            <View style={styles.live}>
              <LiveDot />
              <Text variant="label">{t.day(dayNumber)}</Text>
            </View>
          )}
        </View>
      </View>
      {brief ? (
        <Text variant="verb" style={styles.brief}>
          {brief}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.xs },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wordmark: { fontFamily: font.devanagari, fontSize: 15, lineHeight: 26 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  score: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  greeting: { marginTop: space.xs },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  dateBlock: { alignItems: 'flex-end', gap: 3, paddingBottom: 4 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brief: { marginTop: space.xs },
});
