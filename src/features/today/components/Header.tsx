import { router } from 'expo-router';
import { ChartBar, GearSix } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  type LayoutRectangle,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BriefPart } from '@/domain/today';
import type { Weather } from '@/services/weatherService';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { PressableScale } from '@/ui/PressableScale';
import { Headline, Text } from '@/ui/Text';

import { BriefLine } from './BriefLine';
import { DotSky, useSkyPull } from './DotSky';

const t = strings.today;

type Props = {
  now: number;
  weather: Weather | null;
  /** 0–100, or null while there is nothing to score */
  score: number | null;
  /** the one thing to do next; null while loading */
  next: readonly BriefPart[] | null;
};

/** What the sky keeps clear of. */
const TEXTS = ['weather', 'actions', 'title', 'next'] as const;
type Piece = (typeof TEXTS)[number];

/** "Today." low in the sky as it is outside, the day score and settings above, the next thing below. */
export function Header({ now, weather, score, next }: Props) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  // the sky starts at the screen's own corner, behind the clock
  const above = useSafeAreaInsets().top + space.xs;
  const [horizon, setHorizon] = useState(0);
  const { pull, gesture } = useSkyPull(width);
  const pieces = useRef<Partial<Record<Piece, LayoutRectangle>>>({});
  const texts = useSharedValue<LayoutRectangle[]>([]);
  const measure = (piece: Piece, e: LayoutChangeEvent) => {
    const at = pieces.current;
    const { y, height } = (at[piece] = e.nativeEvent.layout);
    if (piece === 'title') setHorizon(above + y + height);
    texts.set(
      TEXTS.flatMap((key) => {
        const r = at[key];
        return r ? [{ ...r, x: r.x + bento.side, y: r.y + above }] : [];
      }),
    );
  };

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.header}>
        {horizon ? (
          <View style={[styles.sky, { top: -above }]} pointerEvents="none">
            <DotSky
              now={now}
              weather={weather}
              width={width}
              horizon={horizon}
              texts={texts}
              pull={pull}
            />
          </View>
        ) : null}
        <View style={styles.topRow}>
          {weather ? (
            <Text variant="label" color="ink2" onLayout={(e) => measure('weather', e)}>
              {strings.weather.now(weather.tempC, weather.place)}
            </Text>
          ) : null}
          <View style={styles.actions} onLayout={(e) => measure('actions', e)}>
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
        <View style={styles.title} onLayout={(e) => measure('title', e)}>
          <Headline>{t.title}</Headline>
        </View>
        {next ? (
          <View onLayout={(e) => measure('next', e)}>
            <BriefLine parts={next} />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.md },
  sky: { position: 'absolute', left: -bento.side },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginLeft: 'auto' },
  score: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // air for the sun and the moon; as wide as its word, the sky keeps clear of that only
  title: { marginTop: space.xl + space.md, alignSelf: 'flex-start' },
});
