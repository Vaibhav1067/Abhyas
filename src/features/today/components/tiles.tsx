/** The half-width tiles of the Today board. Each takes the `rows` the packing gave it. */
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { formatQty, proteinMet, wholeGrams } from '@/domain/fuel';
import { longestStreak, type Streak } from '@/domain/today';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { DotGrid } from '@/ui/DotGrid';
import { DotNumber } from '@/ui/DotNumber';
import { LavaFill } from '@/ui/LavaFill';
import { Sticker } from '@/ui/Sticker';
import { SummitMap } from '@/ui/SummitMap';
import { Text } from '@/ui/Text';
import { useGoalSticker } from '@/ui/useGoalSticker';
import type { DayKey } from '@/utils/dates';

import type { Board } from '../useTodayBoard';

const t = strings.today;
type Rows = { rows: 1 | 2 };

/** Text sitting low in a tile stays readable only while the liquid covers it. */
const COVERED = 0.55;
/** The same for the small unit line at the very bottom, and the label at the top of a 2-row tile. */
const UNIT_COVERED = 0.15;
const LABEL_COVERED = 0.89;

export function ProteinTile({
  fuel,
  today,
  rows,
  onQuickAdd,
}: Rows & { fuel: Board['fuel']; today: DayKey; onQuickAdd: () => void }) {
  const { c } = useTheme();
  const level = fuel.goalG > 0 ? fuel.grams / fuel.goalG : 0;
  const ink = level > COVERED ? 'onLava' : 'onTile';
  const grams = wholeGrams(fuel.grams);
  const met = proteinMet(fuel.grams, fuel.goalG);
  const sticker = useGoalSticker(today, grams, Math.round(fuel.goalG), fuel.ofToday);
  return (
    <BentoTile
      tone="proteinTile"
      rows={rows}
      clip
      onPress={() => router.navigate('/fuel')}
      onLongPress={onQuickAdd}
      accessibilityLabel={[
        `${t.protein} ${grams} ${t.grams(fuel.goalG)}`,
        met && strings.stickers.goalMet,
        t.holdToAdd,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <LavaFill level={level} color={c.lava} />
      <Text variant="label" color={level > LABEL_COVERED ? 'onLava' : 'onTile2'}>
        {t.protein}
      </Text>
      {sticker ? (
        <Sticker
          label={strings.stickers.goalMet}
          slap={sticker === 'slap'}
          tilt={-6}
          style={styles.goalMet}
        />
      ) : null}
      <View style={styles.bottom}>
        <DotNumber value={grams} size={64} color={ink} />
        <Text variant="label" color={level > UNIT_COVERED ? 'onLava' : 'onTile'}>
          {t.grams(fuel.goalG)}
        </Text>
      </View>
    </BentoTile>
  );
}

export function DsaTile({ dsa, rows }: Rows & { dsa: Board['dsa'] }) {
  return (
    <BentoTile
      tone="dsaTile"
      rows={rows}
      onPress={() => router.navigate('/code')}
      accessibilityLabel={strings.code.campLabel(dsa.solved, dsa.target)}
    >
      <View style={styles.ridge}>
        <SummitMap camp={dsa.solved} summit={dsa.target} mini />
      </View>
      <Text variant="label" color="onTile2">
        {t.dsa}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={dsa.solved} size={38} color="onTile" />
      </View>
    </BentoTile>
  );
}

const ON_FIRE = 7;
const THREE_WEEKS = 21;

export const streakLine = (streaks: readonly Streak[]) =>
  streaks.map((s) => `${t.streaks[s.key]} ${s.days}`).join(' · ');

/** The longest streak; the line at the foot of the screen has them all. */
export function StreakTile({ streaks, rows }: Rows & { streaks: Streak[] }) {
  const best = longestStreak(streaks);
  const days = best?.days ?? 0;
  const label = best && days > 0 ? t.streak(t.streaks[best.key]) : t.noStreak;
  return (
    <BentoTile tone="inkTile" rows={rows} accessibilityLabel={`${label}: ${days}`}>
      <Text variant="label" color="onInkTile" numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={days} size={38} color="streak" />
      </View>
      {days >= THREE_WEEKS ? (
        <Sticker
          key="club"
          label={strings.stickers.threeWeeks}
          variant="cutout"
          size={66}
          tilt={12}
          style={styles.club}
          delay={700}
        />
      ) : days >= ON_FIRE ? (
        <Sticker key="fire" label={strings.stickers.onFire} style={styles.onFire} delay={700} />
      ) : null}
    </BentoTile>
  );
}

/**
 * Where the water number sits in a 2-row tile: under the label while the water is low, at the
 * bottom (in the water) once it is high. Switching at this level keeps ≥ 14 px between the digits
 * and the surface line (waves included) at every level.
 */
const WATER_SWITCH = 0.44;

export function WaterTile({ fuel, rows }: Rows & { fuel: Board['fuel'] }) {
  const { c } = useTheme();
  const level = fuel.waterGoalMl > 0 ? fuel.waterMl / fuel.waterGoalMl : 0;
  const submerged = level >= WATER_SWITCH;
  const ink = submerged ? 'onWater' : 'onTile';
  const litres = (fuel.waterMl / 1000).toFixed(1);
  const goal = strings.fuel.waterOf(formatQty(fuel.waterGoalMl / 1000));
  return (
    <BentoTile
      tone="waterTile"
      rows={rows}
      clip
      onPress={() => router.navigate('/fuel')}
      accessibilityLabel={`${t.water} ${litres} ${goal}`}
    >
      <LavaFill
        level={level}
        color={c.water}
        surfaceColor={c.waterSurface}
        sheenColor={c.waterSheen}
        // no rising blobs: one could float up into the number parked under the label
        blobs={0}
      />
      <Text variant="label" color={level > LABEL_COVERED ? 'onWater' : 'onTile2'}>
        {t.water}
      </Text>
      <View style={[submerged ? styles.bottom : styles.underLabel, styles.inline]}>
        <DotNumber value={litres} size={38} color={ink} />
        <Text variant="label" color={ink}>
          {goal}
        </Text>
      </View>
    </BentoTile>
  );
}

/** Big dots while they fit in three rows of four, small ones after that. */
const BIG_DOTS = { max: 12, columns: 4, size: 30, gap: 9 };
const SMALL_DOTS = { columns: 6, size: 16, gap: 6 };

export function RitualsTile({ rituals, rows }: Rows & { rituals: Board['rituals'] }) {
  const { doneCount, total } = rituals;
  const { columns, size, gap } = total > BIG_DOTS.max ? SMALL_DOTS : BIG_DOTS;
  return (
    <BentoTile
      rows={rows}
      clip
      onPress={() => router.navigate('/plan')}
      accessibilityLabel={strings.habits.doneOf(doneCount, total)}
    >
      <Text variant="label" color="onTile2">
        {t.rituals(doneCount, total)}
      </Text>
      <View style={styles.bottom}>
        <DotGrid
          total={total}
          lit={doneCount}
          columns={columns}
          size={size}
          gap={gap}
          litColor="onTile"
        />
      </View>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto' },
  underLabel: { marginTop: space.xxs },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  ridge: { position: 'absolute', right: 12, top: 12, bottom: 12, width: '56%' },
  goalMet: { position: 'absolute', top: 30, right: 6 },
  onFire: { position: 'absolute', top: -12, right: -6 },
  club: { position: 'absolute', top: -16, right: -10 },
});
