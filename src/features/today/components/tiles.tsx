/** The half-width tiles of the Today board. Each takes the `rows` the packing gave it. */
import { router } from 'expo-router';
import { useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';

import { formatQty, proteinMet, wholeGrams } from '@/domain/fuel';
import type { MochiPose } from '@/domain/mochi';
import { longestStreak, type Streak } from '@/domain/today';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, maxFontScale, space, type } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { LavaFill } from '@/ui/LavaFill';
import { MochiArt } from '@/ui/Mochi';
import { Sticker } from '@/ui/Sticker';
import { SummitMap } from '@/ui/SummitMap';
import { Text } from '@/ui/Text';
import { useGoalSticker } from '@/ui/useGoalSticker';
import type { DayKey } from '@/utils/dates';

import type { Board } from '../useTodayBoard';
import { DotFire } from './DotFire';
import { RitualMarbles } from './RitualMarbles';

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
      <LavaFill level={level} color={c.lava} pours="powder" />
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
        <SummitMap camp={dsa.solved} summit={dsa.target} />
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

/** The streaks that run beside the longest one, which has its own tile: "Protein 9 · DSA 21". */
export function otherStreaks(streaks: readonly Streak[]): string {
  const best = longestStreak(streaks);
  return streaks
    .filter((s) => s !== best && s.days > 0)
    .map((s) => `${t.streaks[s.key]} ${s.days}`)
    .join(' · ');
}

/** The longest streak and its fire; the line at the foot of the screen has the others. */
export function StreakTile({ streaks, rows }: Rows & { streaks: Streak[] }) {
  const best = longestStreak(streaks);
  const days = best?.days ?? 0;
  const label = best && days > 0 ? t.streak(t.streaks[best.key]) : t.noStreak;
  const [words, setWords] = useState({ right: 0, bottom: 0 });
  return (
    <BentoTile tone="inkTile" rows={rows} accessibilityLabel={`${label}: ${days}`}>
      <DotFire days={days} label={words} />
      <Text
        variant="label"
        color="onInkTile"
        numberOfLines={1}
        style={styles.words}
        onLayout={({ nativeEvent: { layout } }) =>
          setWords({ right: layout.x + layout.width, bottom: layout.y + layout.height })
        }
      >
        {label}
      </Text>
      <View style={styles.bottom} pointerEvents="none">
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
export const WATER_SWITCH = 0.44;
const WATER_DIGITS = 38;

const MOCHI = 48;
/** Room for the corners of Mochi's box when it leans with the water. */
const MOCHI_GAP = 3;

/**
 * How close floating Mochi may come to the tile's top and bottom, so it never meets the number.
 * On a 360 dp phone the tile is 162 × 176 and the number line ends near x 117, while Mochi's box
 * starts at 162 − 6 − 48 = 108: too tight side by side, so they are kept apart by height.
 *   low water:  the number takes y 31–72, so Mochi stays below 75 (the surface is at 99 or lower)
 *   high water: the number takes y 122–163, so Mochi stays above 119 (the surface is at 99 or higher)
 * The label, y 13–27, ends well left of x 108. With larger text the number and the tile both grow.
 */
export function mochiLimits(submerged: boolean, fontScale: number) {
  const scale = Math.min(fontScale, maxFontScale);
  const number = WATER_DIGITS * 1.08 * scale;
  const edge = MOCHI_GAP + 1;
  return submerged
    ? { top: edge, bottom: bento.pad + number + MOCHI_GAP }
    : {
        top: bento.pad + type.label.lineHeight * scale + space.xxs + number + MOCHI_GAP,
        bottom: edge,
      };
}

export function WaterTile({
  fuel,
  rows,
  mochi,
}: Rows & {
  fuel: Board['fuel'];
  /** floats in a 2-row tile; null = switched off */
  mochi: MochiPose | null;
}) {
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
        pours
        float={
          mochi && rows === 2
            ? {
                node: <MochiArt pose={mochi} size={MOCHI} />,
                size: MOCHI,
                right: 6,
                ...mochiLimits(submerged, PixelRatio.getFontScale()),
              }
            : undefined
        }
      />
      <Text variant="label" color={level > LABEL_COVERED ? 'onWater' : 'onTile2'}>
        {t.water}
      </Text>
      <View style={[submerged ? styles.bottom : styles.underLabel, styles.inline]}>
        <DotNumber value={litres} size={WATER_DIGITS} color={ink} />
        <Text variant="label" color={ink}>
          {goal}
        </Text>
      </View>
    </BentoTile>
  );
}

/** Every ritual due today is a marble; it wakes up in its own colour when it is done. */
export function RitualsTile({ rituals, rows }: Rows & { rituals: Board['rituals'] }) {
  const { doneCount, total, marbles } = rituals;
  return (
    <BentoTile
      rows={rows}
      clip
      onPress={() => router.navigate('/plan')}
      accessibilityLabel={strings.habits.doneOf(doneCount, total)}
    >
      <RitualMarbles marbles={marbles} />
      <Text variant="label" color="onTile2">
        {t.rituals(doneCount, total)}
      </Text>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto' },
  // as wide as its words, for the fire to measure
  words: { alignSelf: 'flex-start' },
  underLabel: { marginTop: space.xxs },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  ridge: { position: 'absolute', right: 12, top: 12, bottom: 12, width: '56%' },
  goalMet: { position: 'absolute', top: 30, right: 6 },
  onFire: { position: 'absolute', top: -12, right: -6 },
  club: { position: 'absolute', top: -16, right: -10 },
});
