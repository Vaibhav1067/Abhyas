import { StyleSheet, View } from 'react-native';

import type { FocusConfig, FocusState, FocusView } from '@/domain/focus';
import { clock } from '@/features/train/useNow';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { BentoTile } from '@/ui/BentoTile';
import { DotGrid } from '@/ui/DotGrid';
import { DotNumber } from '@/ui/DotNumber';
import { LavaFill } from '@/ui/LavaFill';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';

import { phaseLabel, timeLeft } from '../format';

const f = strings.focus;
/** liquid levels at which the clock and the top row are under the surface */
const CLOCK_UNDER = 0.65;
const TOP_UNDER = 0.93;

type Props = { timer: FocusState | null; view: FocusView | null; config: FocusConfig };

/** The hourglass: focus drips lava into the tile, a break drips water; full = the phase is over. */
export function FocusHero({ timer, view, config }: Props) {
  const { c } = useTheme();
  const phase = timer?.phase ?? 'focus';
  const rest = phase !== 'focus';
  const over = view?.status === 'done';
  // whole seconds, so the liquid springs once a second and not on every tick
  const level = timer && view ? Math.floor(view.elapsedMs / 1000) / (timer.lengthMin * 60) : 0;
  const under = rest ? 'onWater' : 'onLava';
  const top = level >= TOP_UNDER ? under : 'onTile2';
  const time = clock(view ? timeLeft(view) : config.focusMin * 60_000);
  // the full phase on screen already counts; a shorter rhythm never shows more dots than it has
  const rounds = Math.min(config.longEvery, (timer?.rounds ?? 0) + (over && !rest ? 1 : 0));

  return (
    <BentoTile tone={rest ? 'waterTile' : 'tile'} rows={4} clip>
      <LavaFill
        level={level}
        color={rest ? c.water : c.lava}
        surfaceColor={rest ? c.waterSurface : undefined}
        sheenColor={rest ? c.waterSheen : undefined}
        blobs={view?.status === 'running' ? 3 : 1}
        drips={view?.status === 'running'}
      />
      <View style={styles.top}>
        <Text variant="label" color={top} accessibilityLiveRegion="polite">
          {phaseLabel(phase, view?.status ?? 'running')}
        </Text>
        <DotGrid
          total={config.longEvery}
          lit={rounds}
          size={10}
          litColor={level >= TOP_UNDER ? under : 'onTile'}
          accessibilityLabel={f.rounds(rounds, config.longEvery)}
        />
      </View>
      <View style={styles.clock}>
        <DotNumber
          value={time}
          size={time.length > 5 ? 60 : 84}
          color={level >= CLOCK_UNDER ? under : 'onTile'}
          accessibilityLabel={f.left(time)}
        />
      </View>
      {over && !rest ? <Sticker label={f.sticker} tilt={-6} style={styles.sticker} /> : null}
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clock: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sticker: { position: 'absolute', right: 20, bottom: 24 },
});
