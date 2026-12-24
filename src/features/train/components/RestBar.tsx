import { X } from 'phosphor-react-native';
import { useEffect, useRef, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import type { AppSettings } from '@/domain/settings';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { LavaFill } from '@/ui/LavaFill';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { adjustRest, stopRest } from '../restTimer';
import { clock, useNow } from '../useNow';

type Props = {
  timer: AppSettings['restTimer'];
  /** "Next: Bench press · set 3 · 60 × 8"; null when no set is left */
  next: string | null;
  style?: StyleProp<ViewStyle>;
};

/**
 * The rest countdown, read from a stored end time: its lava drains with the time left. ±15 s, skip;
 * it clears itself when done. Laid out in the flow, so it never covers what is above or below it.
 */
export function RestBar({ timer, next, style }: Props) {
  const { c } = useTheme();
  const endsAt = timer?.endsAt ?? null;
  const now = useNow(250, endsAt !== null);
  const left = endsAt === null ? 0 : endsAt - now;
  const buzzed = useRef<number | null>(null);
  useEffect(() => {
    if (endsAt === null || left > 0 || buzzed.current === endsAt) return;
    buzzed.current = endsAt;
    // only buzz if it ran out while we watched, not for a timer that ended while the app was closed
    if (now - endsAt < 2000) haptics.go();
    void stopRest();
  }, [endsAt, left, now]);
  // where the digits sit in the liquid's box (they move with the font scale)
  const [height, setHeight] = useState(0);
  const [digitsY, setDigitsY] = useState(0);
  if (!timer || left <= 0) return null;

  const level = Math.min(1, left / (timer.totalSec * 1000));
  // the digits take the liquid's ink only while it covers them to the top: the tile's own ink still
  // reads on lava at their size, the liquid's ink does not read on a dark tile
  const covered = height > 0 && level > 1 - digitsY / height;

  const btn = (label: string, text: string, onPress: () => void) => (
    <PressableScale
      haptic
      hitSlop={6}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.btn, { backgroundColor: c.tileHi }]}
    >
      <Text variant="verb">{text}</Text>
    </PressableScale>
  );
  return (
    <View style={[styles.tile, { backgroundColor: c.proteinTile }, style]}>
      {/* small text stays out of the liquid: in Night neither ink reads on both sides of the surface */}
      <View style={styles.words}>
        {/* only the label is live: on the tile, TalkBack would read every second out loud */}
        <Text variant="label" color="onTile" accessibilityLiveRegion="polite">
          {strings.workout.rest}
        </Text>
        {next ? (
          <Text variant="body" color="onTile" numberOfLines={2}>
            {next}
          </Text>
        ) : null}
      </View>
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={styles.liquid}>
        {/* no rising blobs: one could float up behind the countdown */}
        <LavaFill level={level} color={c.lava} blobs={0} />
        <View style={styles.time} onLayout={(e) => setDigitsY(e.nativeEvent.layout.y)}>
          <DotNumber
            value={clock(left + 999)}
            size={36}
            color={covered ? 'onLava' : 'onTile'}
            accessibilityLabel={clock(left + 999)}
          />
        </View>
        {btn(strings.workout.restMinus, '−15', () => void adjustRest(-15))}
        {btn(strings.workout.restPlus, '+15', () => void adjustRest(15))}
        <PressableScale
          haptic
          hitSlop={6}
          accessibilityLabel={strings.workout.restSkip}
          onPress={() => void stopRest()}
          style={[styles.btn, { backgroundColor: c.ink }]}
        >
          <X size={20} weight="bold" color={c.bg} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: bento.radius, borderCurve: 'continuous', overflow: 'hidden' },
  // the liquid's waves rise a few px above its box: clear of the text's descenders
  words: { padding: bento.pad, paddingBottom: space.xs, gap: space.xxs },
  liquid: {
    minHeight: 76,
    paddingHorizontal: bento.pad,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    overflow: 'hidden',
  },
  time: { flex: 1 },
  btn: { width: 52, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
