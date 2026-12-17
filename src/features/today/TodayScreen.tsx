import { router } from 'expo-router';
import { Check, GearSix, Timer } from 'phosphor-react-native';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { APP_NAME, APP_NAME_DEVANAGARI } from '@/config/app';
import { QuickAddTiles } from '@/features/fuel/QuickAddTiles';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { font, space } from '@/theme/tokens';
import { BentoCol, BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotGrid } from '@/ui/DotGrid';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList, Row } from '@/ui/HairlineList';
import { LavaFill } from '@/ui/LavaFill';
import { LiveDot } from '@/ui/LiveDot';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Sticker } from '@/ui/Sticker';
import { SummitMap } from '@/ui/SummitMap';
import { Headline, Text } from '@/ui/Text';

import { todayMock as m } from './mock';

/** Text sitting low in a tile stays readable only while the liquid covers it. */
const COVERED = 0.55;

function Header() {
  const { c } = useTheme();
  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <Text style={[styles.wordmark, { color: c.ink2 }]} accessibilityLabel={APP_NAME}>
          {APP_NAME_DEVANAGARI}
        </Text>
        {/* shortcut: the gear opens the Design Gallery until Settings exists (M2) */}
        <PressableScale
          hitSlop={12}
          accessibilityLabel={strings.today.settings}
          onPress={() => router.push('/gallery')}
        >
          <GearSix size={22} weight="bold" color={c.ink} />
        </PressableScale>
      </View>
      <View style={styles.titleRow}>
        <Headline>{strings.today.title}</Headline>
        <View style={styles.dateBlock}>
          <Text variant="label" color="ink2">
            {m.date}
          </Text>
          <View style={styles.live}>
            <LiveDot />
            <Text variant="label">{strings.today.day(m.day)}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function ProteinTile({ onLongPress }: { onLongPress: () => void }) {
  const { c } = useTheme();
  const level = m.protein.value / m.protein.goal;
  const ink = level > COVERED ? 'onLava' : 'onTile';
  return (
    <BentoTile
      tone="proteinTile"
      rows={2}
      clip
      onPress={() => router.navigate('/fuel')}
      onLongPress={onLongPress}
      accessibilityLabel={`${strings.today.protein} ${m.protein.value} ${strings.today.grams(m.protein.goal)}`}
    >
      <LavaFill level={level} color={c.lava} />
      <Text variant="label" color="onTile2">
        {strings.today.protein}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={m.protein.value} size={64} color={ink} />
        <Text variant="label" color={ink}>
          {strings.today.grams(m.protein.goal)}
        </Text>
      </View>
    </BentoTile>
  );
}

function DsaTile() {
  return (
    <BentoTile
      tone="dsaTile"
      onPress={() => router.navigate('/code')}
      accessibilityLabel={`${strings.today.dsa} ${m.dsa.camp} of ${m.dsa.summit}`}
    >
      <View style={styles.ridge}>
        <SummitMap camp={m.dsa.camp} summit={m.dsa.summit} mini />
      </View>
      <Text variant="label" color="onTile2">
        {strings.today.dsa}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={m.dsa.camp} size={38} color="onTile" />
      </View>
    </BentoTile>
  );
}

function StreakTile() {
  const { name } = useTheme();
  return (
    <BentoTile tone="inkTile" accessibilityLabel={`${strings.today.streak} ${m.streak}`}>
      <Text variant="label" color="onInkTile">
        {strings.today.streak}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={m.streak} size={38} color="streak" />
      </View>
      {name === 'paper' ? (
        <Sticker label={strings.stickers.onFire} style={styles.onFire} delay={700} />
      ) : (
        <Sticker
          label={strings.stickers.threeWeeks}
          variant="cutout"
          size={66}
          tilt={12}
          style={styles.club}
          delay={700}
        />
      )}
    </BentoTile>
  );
}

function SessionTile() {
  return (
    <BentoTile
      tone="sessionTile"
      breathe
      onPress={() => router.navigate('/train')}
      accessibilityLabel={`${strings.today.beginSession}, ${m.session.meta}`}
    >
      <View style={styles.session}>
        <View style={styles.flex}>
          <Text variant="label" color="onSession2">
            {m.session.meta}
          </Text>
          <Text variant="title" color="onSession" style={styles.sessionVerb}>
            {strings.today.beginSession}
          </Text>
        </View>
        <Button variant="circle" label={strings.today.beginSession} size={54} />
      </View>
    </BentoTile>
  );
}

/**
 * Where the water number sits in a 2-row tile: under the label while the water is low, at the
 * bottom (in the water) once it is high. Switching at this level keeps ≥ 14 px between the digits
 * and the surface line (waves included) at every level.
 */
const WATER_SWITCH = 0.44;

function WaterTile() {
  const { c } = useTheme();
  const level = m.water.litres / m.water.goal;
  const submerged = level >= WATER_SWITCH;
  const ink = submerged ? 'onWater' : 'onTile';
  return (
    <BentoTile
      tone="waterTile"
      rows={2}
      clip
      accessibilityLabel={`${strings.today.water} ${m.water.value} ${strings.today.litres(m.water.goal)}`}
    >
      <LavaFill
        level={level}
        color={c.water}
        surfaceColor={c.waterSurface}
        sheenColor={c.waterSheen}
        // no rising blobs: one could float up into the number parked under the label
        blobs={0}
      />
      <Text variant="label" color="onTile2">
        {strings.today.water}
      </Text>
      <View style={[submerged ? styles.bottom : styles.underLabel, styles.inline]}>
        <DotNumber value={m.water.value} size={38} color={ink} />
        <Text variant="label" color={ink}>
          {strings.today.litres(m.water.goal)}
        </Text>
      </View>
    </BentoTile>
  );
}

function RitualsTile() {
  const { done, total } = m.rituals;
  return (
    <BentoTile rows={2} onPress={() => router.navigate('/plan')}>
      <Text variant="label" color="onTile2">
        {strings.today.rituals(done, total)}
      </Text>
      <View style={styles.bottom}>
        <DotGrid total={total} lit={done} columns={4} size={30} gap={9} litColor="onTile" />
      </View>
    </BentoTile>
  );
}

function TickCircle({ done }: { done: boolean }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.tick,
        done ? { backgroundColor: c.ink } : { borderWidth: 2, borderColor: c.dotOff },
      ]}
    >
      {done ? <Check size={14} weight="bold" color={c.bg} /> : null}
    </View>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="label" color="ink2" style={styles.sectionLabel} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Static M1 mock of Today: the bento board, then habits, what's ahead and focus. */
export function TodayScreen() {
  const { c } = useTheme();
  const sheet = useRef<SheetRef>(null);
  return (
    <Screen
      overlay={
        <Sheet ref={sheet} title={strings.today.quickAdd}>
          <QuickAddTiles layout="grid" onAdd={() => sheet.current?.dismiss()} />
        </Sheet>
      }
    >
      <Header />

      <BentoRow>
        <ProteinTile onLongPress={() => sheet.current?.present()} />
        <BentoCol>
          <DsaTile />
          <StreakTile />
        </BentoCol>
      </BentoRow>
      <SessionTile />
      {/* water mirrors the protein hero on the other side: the board zig-zags */}
      <BentoRow>
        <RitualsTile />
        <WaterTile />
      </BentoRow>

      <SectionLabel>{strings.today.habits}</SectionLabel>
      <HairlineList>
        {m.habits.map((h) => (
          <Row
            key={h.title}
            title={h.title}
            leading={<TickCircle done={h.done} />}
            trailing={
              <DotGrid
                total={7}
                lit={h.week}
                size={7}
                gap={4}
                accessibilityLabel={strings.today.weekOf(h.week)}
              />
            }
          />
        ))}
      </HairlineList>

      <SectionLabel>{strings.today.ahead}</SectionLabel>
      <HairlineList>
        {m.ahead.map((a) => (
          <Row
            key={a.title}
            title={a.title}
            subtitle={a.tag}
            leading={
              <View style={styles.countdown}>
                <DotNumber value={a.count} size={32} color={a.overdue ? 'alert' : 'ink'} />
                <Text variant="label" color={a.overdue ? 'alertText' : 'ink2'}>
                  {a.unit}
                </Text>
              </View>
            }
          />
        ))}
        <Row
          title={strings.today.focus}
          leading={
            <View style={styles.countdown}>
              <Timer size={26} weight="bold" color={c.ink} />
            </View>
          }
          trailing={
            <View style={styles.inline}>
              <DotNumber value={m.focusMinutes} size={24} />
              <Text variant="label" color="ink2">
                {strings.today.focusToday}
              </Text>
            </View>
          }
          onPress={() => {}}
        />
      </HairlineList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { marginBottom: space.xs },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wordmark: { fontFamily: font.devanagari, fontSize: 15, lineHeight: 26 },
  titleRow: {
    marginTop: space.xs,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  dateBlock: { alignItems: 'flex-end', gap: 3, paddingBottom: 4 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bottom: { marginTop: 'auto' },
  underLabel: { marginTop: space.xxs },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  ridge: { position: 'absolute', right: 12, top: 12, bottom: 12, width: '56%' },
  onFire: { position: 'absolute', top: -12, right: -6 },
  club: { position: 'absolute', top: -16, right: -10 },
  session: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  sessionVerb: { marginTop: 6 },
  tick: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { marginTop: space.md },
  countdown: { width: 76, alignItems: 'flex-start', paddingVertical: 6 },
});
