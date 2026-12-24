import { Archive, BookOpen, Pill, Plus, Trash } from 'phosphor-react-native';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { APP_NAME_DEVANAGARI } from '@/config/app';
import { QuickAddTiles } from '@/features/fuel/QuickAddTiles';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { type ThemePref, useUiStore } from '@/store/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, type ColorTokens, font, space, type TypeVariant } from '@/theme/tokens';
import { BentoCol, BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotGrid } from '@/ui/DotGrid';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Heatmap } from '@/ui/Heatmap';
import { LavaFill } from '@/ui/LavaFill';
import { LineChart } from '@/ui/LineChart';
import { LiveDot } from '@/ui/LiveDot';
import { PaperMountain } from '@/ui/PaperMountain';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { Sticker } from '@/ui/Sticker';
import { SummitMap } from '@/ui/SummitMap';
import { TabBarView } from '@/ui/TabBar';
import { Headline, Text } from '@/ui/Text';

// Gallery-only sample content (dev screen), deliberately not in strings.ts.
const TYPE_SAMPLES: [TypeVariant, string][] = [
  ['headline', '28 g to go.'],
  ['title', 'Begin session'],
  ['verb', '+ 2 eggs'],
  ['body', 'Three sets of eight at 60 kg.'],
  ['caption', 'Last done Monday'],
  ['label', 'Push day · 6 ex'],
];
const SWATCHES: (keyof ColorTokens)[] = [
  'bg',
  'tile',
  'ink',
  'ink2',
  'alert',
  'proteinTile',
  'lava',
  'dsaTile',
  'sessionTile',
  'waterTile',
  'water',
  'habitTile',
  'sticker',
  'map',
  'dotOff',
];

/** deterministic pseudo-random so screenshots are stable */
function seeded(n: number, seed = 7) {
  let s = seed;
  return Array.from({ length: n }, () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  });
}
const HEAT = seeded(24 * 7).map((r, i) => (i % 7 === 6 ? Math.floor(r * 2) : Math.floor(r * 5)));
const WEIGHT = seeded(30, 3).map((r, i) => 71.8 - i * 0.04 + (r - 0.5) * 0.6);

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" color="ink2" accessibilityRole="header">
        {label}
      </Text>
      {children}
    </View>
  );
}

function ThemeSwitch() {
  const pref = useUiStore((s) => s.themePref);
  const setPref = useUiStore((s) => s.setThemePref);
  const { c } = useTheme();
  return (
    <View
      style={styles.switch}
      accessibilityRole="radiogroup"
      accessibilityLabel={strings.gallery.theme}
    >
      {(['paper', 'night', 'system'] as ThemePref[]).map((p) => {
        const on = p === pref;
        return (
          <PressableScale
            key={p}
            haptic
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={strings.gallery.themes[p]}
            onPress={() => setPref(p)}
            style={[styles.segment, { backgroundColor: on ? c.ink : c.tile }]}
          >
            <Text variant="verb" color={on ? 'bg' : 'ink'}>
              {strings.gallery.themes[p]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Every ui/ component in one scroll, with a live theme switch. */
export function GalleryScreen() {
  const { c } = useTheme();
  const sheet = useRef<SheetRef>(null);
  const [protein, setProtein] = useState(92);
  const [water, setWater] = useState(1.8);
  const [lit, setLit] = useState(4);
  const [camp, setCamp] = useState(47);
  const [slaps, setSlaps] = useState(0);
  const [tab, setTab] = useState(0);
  const proteinLevel = Math.min(protein / 120, 1);

  return (
    <Screen
      overlay={
        <Sheet ref={sheet} title={strings.today.quickAdd}>
          <QuickAddTiles
            onPick={(a) => {
              // mock grams per tile; the real ones live on the Fuel screen
              setProtein((p) => p + { protein: 10, eggs: 12, whey: 24, search: 0 }[a]);
              sheet.current?.dismiss();
            }}
          />
        </Sheet>
      }
    >
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: c.ink2 }]}>{APP_NAME_DEVANAGARI}</Text>
        <Headline>{strings.gallery.title}</Headline>
      </View>
      <ThemeSwitch />

      <Section label="BentoTile · LavaFill · DotNumber · Stepper">
        <BentoRow>
          <BentoTile tone="proteinTile" rows={2} clip>
            <LavaFill level={proteinLevel} color={c.lava} pours="powder" />
            <Text variant="label" color="onTile2">
              Protein
            </Text>
            <View style={styles.bottom}>
              <DotNumber
                value={protein}
                size={56}
                color={proteinLevel > 0.55 ? 'onLava' : 'onTile'}
              />
            </View>
          </BentoTile>
          <BentoCol>
            <BentoTile tone="waterTile" clip>
              <LavaFill
                level={water / 3}
                color={c.water}
                surfaceColor={c.waterSurface}
                sheenColor={c.waterSheen}
                blobs={1}
              />
              <Text variant="label" color="onTile2">
                Water
              </Text>
              <View style={styles.bottom}>
                <DotNumber
                  value={water.toFixed(1)}
                  size={30}
                  color={water / 3 > 0.55 ? 'onWater' : 'onTile'}
                />
              </View>
            </BentoTile>
            <BentoTile
              tone="sessionTile"
              breathe
              onPress={() => {
                haptics.pour();
                setWater((w) => (w >= 3 ? 0.3 : Math.round((w + 0.3) * 10) / 10));
              }}
              accessibilityLabel="Pour water"
            >
              <Text variant="label" color="onSession2">
                breathe · tap
              </Text>
              <Text variant="title" color="onSession" style={styles.bottom}>
                Pour 300 ml
              </Text>
            </BentoTile>
          </BentoCol>
        </BentoRow>
        <View style={styles.center}>
          <Stepper
            value={protein}
            onChange={(n) => {
              if (n > protein) haptics.pour();
              setProtein(n);
            }}
            step={8}
            min={0}
            max={160}
            unit="g"
            accessibilityLabel="Protein"
          />
        </View>
      </Section>

      <Section label="DotGrid · LiveDot">
        <BentoTile rows={1} onPress={() => setLit((n) => (n >= 8 ? 0 : n + 1))}>
          <View style={styles.live}>
            <LiveDot />
            <Text variant="label" color="onTile2">
              {`Rituals ${lit}/8 · tap to light the next`}
            </Text>
          </View>
          <View style={styles.bottom}>
            <DotGrid total={8} lit={lit} size={18} gap={8} litColor="onTile" />
          </View>
        </BentoTile>
      </Section>

      <Section label="PaperMountain · tap to climb, drag to turn">
        <BentoTile tone="map" rows={5} clip onPress={() => setCamp((n) => (n >= 200 ? 0 : n + 15))}>
          <PaperMountain camp={camp} summit={200} />
          <View style={[styles.bottom, styles.right]} pointerEvents="none">
            <DotNumber value={camp} size={40} />
          </View>
        </BentoTile>
        <BentoRow>
          <BentoTile tone="dsaTile">
            <View style={styles.ridge}>
              <SummitMap camp={camp} summit={200} />
            </View>
            <Text variant="label" color="onTile2">
              Mini
            </Text>
          </BentoTile>
          <BentoTile tone="inkTile">
            <Text variant="label" color="onInkTile">
              Streak
            </Text>
            <View style={styles.bottom}>
              <DotNumber value={21} size={34} color="streak" />
            </View>
          </BentoTile>
        </BentoRow>
      </Section>

      <Section label="Sticker · tap to slap again">
        <PressableScale onPress={() => setSlaps((n) => n + 1)} style={styles.stickers}>
          <Sticker key={`a${slaps}`} label="best yet" />
          <Sticker key={`b${slaps}`} label="on fire" tilt={6} delay={550} />
          <Sticker key={`c${slaps}`} label="3 week club" variant="cutout" tilt={10} delay={700} />
          <Sticker key={`d${slaps}`} label="1 review due!" tilt={-3} delay={850} />
        </PressableScale>
      </Section>

      <Section label="Type">
        {TYPE_SAMPLES.map(([v, sample]) => (
          <View key={v} style={styles.typeRow}>
            <Text variant="label" color="ink2" style={styles.typeName}>
              {v}
            </Text>
            <Text variant={v} style={styles.flex} numberOfLines={1}>
              {sample}
            </Text>
          </View>
        ))}
        <View style={styles.typeRow}>
          <Text variant="label" color="ink2" style={styles.typeName}>
            doto
          </Text>
          <View style={[styles.flex, styles.inline]}>
            <DotNumber value={22} size={22} />
            <DotNumber value={40} size={40} />
            <DotNumber value={64} size={64} />
          </View>
        </View>
        <View style={styles.typeRow}>
          <Text variant="label" color="ink2" style={styles.typeName}>
            marker
          </Text>
          <RNText style={[styles.marker, { color: c.ink }]}>nothing yet</RNText>
        </View>
        <View style={styles.typeRow}>
          <Text variant="label" color="ink2" style={styles.typeName}>
            cut-out
          </Text>
          <RNText style={[styles.cutout, { color: c.ink }]}>3 WEEK CLUB</RNText>
        </View>
        <View style={styles.typeRow}>
          <Text variant="label" color="ink2" style={styles.typeName}>
            deva
          </Text>
          <RNText style={[styles.deva, { color: c.ink }]}>{APP_NAME_DEVANAGARI}</RNText>
        </View>
      </Section>

      <Section label="Colour">
        <View style={styles.swatches}>
          {SWATCHES.map((k) => (
            <View key={k} style={styles.swatch}>
              <View style={[styles.chip, { backgroundColor: c[k], borderColor: c.dotOff }]} />
              <Text variant="label" color="ink2" numberOfLines={1}>
                {k}
              </Text>
            </View>
          ))}
        </View>
      </Section>

      <Section label="Button">
        <View style={styles.buttons}>
          <Button variant="circle" label="Begin" />
          <Button variant="circle" label="Add" icon={Plus} size={44} />
          <View style={styles.flex}>
            <Button label="Log a walk" tone="dsaTile" onTone="onTile" />
          </View>
        </View>
        <Button label="Begin session" />
      </Section>

      <Section label="List · swipe left">
        <HairlineList>
          <Row
            title="Read 20 pages"
            icon={BookOpen}
            trailing={<DotGrid total={7} lit={5} size={7} gap={4} />}
            actions={[
              { icon: Archive, label: 'Archive', onPress: () => {} },
              { icon: Trash, label: 'Delete', onPress: () => {} },
            ]}
          />
          <Row
            title="Creatine, 5 g"
            icon={Pill}
            trailing="08:30"
            actions={[{ icon: Archive, label: 'Archive', onPress: () => {} }]}
          />
          <Row
            title="Hostel fee"
            subtitle="Admin · 1 day late"
            subtitleColor="alertText"
            leading={<DotNumber value={1} size={28} color="alert" />}
          />
        </HairlineList>
      </Section>

      <Section label="Heatmap · 24 weeks">
        <BentoTile rows={1.6}>
          <Heatmap levels={HEAT} accessibilityLabel="Practice over the last 24 weeks" />
        </BentoTile>
      </Section>

      <Section label="Line chart · drag to scrub">
        <LineChart
          data={WEIGHT}
          xLabels={['17 Nov', '1 Dec', '16 Dec']}
          format={(n) => n.toFixed(1)}
          accessibilityLabel="Body weight, last 30 days"
        />
      </Section>

      <Section label="Empty state">
        <EmptyState note="nothing yet — add your first meal →" />
      </Section>

      <Section label="Sheet">
        <Button
          label="Open quick add"
          tone="sessionTile"
          onTone="onSession"
          onPress={() => sheet.current?.present()}
        />
      </Section>

      <Section label="Tab bar">
        <TabBarView active={tab} onSelect={setTab} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { marginTop: space.xs },
  wordmark: { fontFamily: font.devanagari, fontSize: 15, lineHeight: 26 },
  switch: { flexDirection: 'row', gap: bento.gap, marginTop: space.xs },
  segment: {
    flex: 1,
    height: 52,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { marginTop: space.lg, gap: bento.gap },
  bottom: { marginTop: 'auto' },
  right: { alignSelf: 'flex-end' },
  center: { alignItems: 'center', marginTop: space.xs },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ridge: { position: 'absolute', right: 12, top: 12, bottom: 12, width: '64%' },
  stickers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 30 },
  typeName: { width: 64 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  marker: { fontFamily: font.marker, fontSize: 22, lineHeight: 30 },
  cutout: { fontFamily: font.cutout, fontSize: 13, lineHeight: 18 },
  deva: { fontFamily: font.devanagari, fontSize: 22, lineHeight: 36 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: 70, gap: 4 },
  chip: { height: 40, borderRadius: 12, borderWidth: 1 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
