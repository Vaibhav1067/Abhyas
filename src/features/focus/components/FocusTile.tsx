import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { focusView } from '@/domain/focus';
import { useSettings } from '@/features/settings/repo';
import { clock, useNow } from '@/features/train/useNow';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { LiveDot } from '@/ui/LiveDot';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import { phaseLabel, timeLeft } from '../format';
import { useFocusMinutes } from '../repo';

const f = strings.focus;

/** The way into the timer: quiet until it runs, then the dark tile with the phase and its time left. */
export function FocusTile() {
  const { settings } = useSettings();
  const timer = settings.focusTimer;
  const now = useNow(1000, timer !== null);
  const today = useToday();
  const { byDay } = useFocusMinutes(today, today);
  const minutes = byDay.get(today) ?? 0;
  const open = () => router.push('/plan/focus');

  const view = timer && focusView(timer, now);
  const label = timer && view ? phaseLabel(timer.phase, view.status) : null;
  const verb = timer && view?.status === 'done' ? f.overBody[timer.phase] : timer ? null : f.start;
  const left = view && view.status !== 'done' ? clock(timeLeft(view)) : null;
  const ink = timer ? 'onInkTile' : 'onTile';

  return (
    <BentoTile
      tone={timer ? 'inkTile' : 'tile'}
      onPress={open}
      accessibilityLabel={[
        label,
        verb,
        left ? f.left(left) : minutes ? `${minutes} ${f.minToday}` : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.row}>
        <View style={[styles.text, !label && styles.alone]}>
          {label ? (
            <View style={styles.label}>
              <Text variant="label" color={ink}>
                {label}
              </Text>
              {view?.status === 'running' ? <LiveDot /> : null}
            </View>
          ) : null}
          {verb ? (
            <Text variant="verb" color={ink} numberOfLines={1}>
              {verb}
            </Text>
          ) : null}
        </View>
        {left || minutes ? (
          <View style={styles.number}>
            <DotNumber value={left ?? minutes} size={38} color={timer ? 'streak' : ink} />
            {left ? null : (
              <Text variant="label" color={ink}>
                {f.minToday}
              </Text>
            )}
          </View>
        ) : null}
      </View>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', gap: space.sm },
  // a lone verb sits at the bottom, like every tile's
  text: { flex: 1, justifyContent: 'space-between' },
  alone: { justifyContent: 'flex-end' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  number: { alignSelf: 'flex-end', alignItems: 'flex-end' },
});
