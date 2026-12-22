import { X } from 'phosphor-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { adjustRest, stopRest } from '../restTimer';
import { clock, useNow } from '../useNow';

/** The rest countdown, read from a stored end time: ±15 s, skip; it clears itself when done. */
export function RestBar({ endsAt }: { endsAt: number | null }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(250, endsAt !== null);
  const left = endsAt === null ? 0 : endsAt - now;
  const buzzed = useRef<number | null>(null);
  useEffect(() => {
    if (endsAt === null || left > 0 || buzzed.current === endsAt) return;
    buzzed.current = endsAt;
    // only buzz if it ran out while we watched, not for a timer that ended while the app was closed
    if (now - endsAt < 2000) haptics.success();
    void stopRest();
  }, [endsAt, left, now]);
  if (endsAt === null || left <= 0) return null;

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
    <View style={[styles.bar, { backgroundColor: c.tile, bottom: insets.bottom + space.xs }]}>
      <View style={styles.time}>
        {/* only the label is live: on the bar, TalkBack would read every second out loud */}
        <Text variant="label" color="ink2" accessibilityLiveRegion="polite">
          {strings.workout.rest}
        </Text>
        <DotNumber value={clock(left + 999)} size={30} accessibilityLabel={clock(left + 999)} />
      </View>
      {btn(strings.workout.restMinus, '−15', () => void adjustRest(-15))}
      {btn(strings.workout.restPlus, '+15', () => void adjustRest(15))}
      <PressableScale
        haptic
        hitSlop={6}
        accessibilityLabel={strings.workout.restSkip}
        onPress={() => void stopRest()}
        style={[styles.btn, { backgroundColor: c.cta }]}
      >
        <X size={20} weight="bold" color={c.onCta} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: bento.side,
    right: bento.side,
    minHeight: 68,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  time: { flex: 1 },
  btn: { width: 52, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
