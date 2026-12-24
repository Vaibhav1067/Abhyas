import { router } from 'expo-router';
import { ArrowRight } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { LiveDot } from '@/ui/LiveDot';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';

import type { Session } from '../useTodayBoard';

const t = strings.today;
const tr = strings.train;
const CIRCLE = 54;

type Words = {
  /** the line above */
  meta: string;
  verb: string;
  /** for a screen reader, when the arrow alone says what a tap does */
  spoken?: string;
  go: () => void;
};

function describe(s: Session): Words {
  switch (s.kind) {
    case 'running':
      return { meta: tr.inProgress, verb: t.resume, go: () => router.push('/train/workout') };
    case 'day':
      return {
        meta: tr.meta(s.exercises, s.minutes),
        verb: s.name,
        spoken: t.beginSession,
        // navigate, not push: a double tap must not leave a second preview under the workout
        go: () => router.navigate({ pathname: '/train/start', params: { dayId: s.dayId } }),
      };
    case 'done':
      return {
        // a walk or a run has minutes only
        meta: s.volumeKg
          ? tr.doneOn(s.minutes, s.volumeKg.toLocaleString('en-IN'))
          : t.minutes(s.minutes),
        verb: tr.doneToday,
        go: () => router.push({ pathname: '/train/detail', params: { id: s.id } }),
      };
    case 'rest':
    case 'skipped':
      return {
        meta: t.logWalk,
        verb: s.kind === 'rest' ? tr.restDay : tr.skipped,
        go: () => router.push('/train/cardio'),
      };
    case 'free':
      return { meta: tr.beginEmpty, verb: tr.freeDay, go: () => router.navigate('/train') };
    case 'noSplit':
      return {
        meta: strings.settings.splitTile,
        verb: tr.noSplit,
        go: () => router.push('/settings/split'),
      };
  }
}

/** Today's session: preview it, resume the running one, or see that it is done or a rest day. */
export function SessionTile({ session }: { session: Session }) {
  const { c } = useTheme();
  const { meta, verb, spoken, go } = describe(session);
  const running = session.kind === 'running';
  const act = running || session.kind === 'day';
  const best = session.kind === 'done' && session.bests > 0;
  return (
    <BentoTile
      tone="sessionTile"
      breathe={act}
      onPress={go}
      accessibilityLabel={[spoken, verb, meta, best && strings.stickers.newBest]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.row}>
        <View style={styles.flex}>
          <View style={styles.meta}>
            {running ? <LiveDot /> : null}
            <Text variant="label" color="onSession2" numberOfLines={1} style={styles.shrink}>
              {meta}
            </Text>
          </View>
          <Text variant="title" color="onSession" numberOfLines={1}>
            {verb}
          </Text>
        </View>
        {best ? <Sticker label={strings.stickers.newBest} tilt={-6} delay={700} /> : null}
        {/* the whole tile is the button; the circle only draws it */}
        {act ? (
          <View style={[styles.circle, { backgroundColor: c.cta }]}>
            <ArrowRight size={CIRCLE * 0.42} weight="bold" color={c.onCta} />
          </View>
        ) : null}
      </View>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  shrink: { flexShrink: 1 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
