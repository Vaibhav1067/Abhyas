import { Barbell, CalendarCheck, Code, ForkKnife, House, type Icon } from 'phosphor-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

import { PressableScale } from './PressableScale';

export type TabSpec = {
  key: 'index' | 'train' | 'fuel' | 'code' | 'plan';
  label: string;
  icon: Icon;
};

export const TABS: TabSpec[] = [
  { key: 'index', label: strings.tabs.today, icon: House },
  { key: 'train', label: strings.tabs.train, icon: Barbell },
  { key: 'fuel', label: strings.tabs.fuel, icon: ForkKnife },
  { key: 'code', label: strings.tabs.code, icon: Code },
  { key: 'plan', label: strings.tabs.plan, icon: CalendarCheck },
];

export const TAB_BAR_HEIGHT = 64;
/** distance of the floating bar above the bottom safe area */
export const TAB_BAR_GAP = 12;
const PUCK = 46;

function Tab({
  label,
  icon: Glyph,
  active,
  onPress,
}: {
  label: string;
  icon: Icon;
  active: boolean;
  onPress: () => void;
}) {
  const { c, name } = useTheme();
  const reduceMotion = useReducedMotion();
  const on = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    const to = active ? 1 : 0;
    on.set(reduceMotion ? withTiming(to, { duration: 120 }) : withSpring(to, motion.spring));
  }, [active, reduceMotion, on]);
  const indicator = useAnimatedStyle(() => ({
    opacity: on.get(),
    transform: [{ scale: reduceMotion ? 1 : 0.4 + 0.6 * on.get() }],
  }));
  const paper = name === 'paper';

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={styles.tab}
    >
      {/* Paper: a cream puck behind the active icon. Night: a red dot under it. */}
      {paper ? (
        <Animated.View style={[styles.puck, { backgroundColor: c.bg }, indicator]} />
      ) : (
        <Animated.View style={[styles.dot, { backgroundColor: c.alert }, indicator]} />
      )}
      <Glyph size={24} weight="bold" color={active ? (paper ? c.ink : c.onBar) : c.onBar2} />
    </PressableScale>
  );
}

type Props = {
  active: number;
  onSelect: (index: number) => void;
  /** the visible tabs (hidden modules drop out); all by default */
  tabs?: TabSpec[];
};

/** Floating bento bar: an ink tile in Paper, a grey tile in Night. Icon-only, bold Phosphor. */
export function TabBarView({ active, onSelect, tabs = TABS }: Props) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: c.bar }]}>
      {tabs.map((t, i) => (
        <Tab
          key={t.key}
          label={t.label}
          icon={t.icon}
          active={i === active}
          onPress={() => {
            if (i !== active) haptics.selection();
            onSelect(i);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 6,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  puck: { position: 'absolute', width: PUCK, height: PUCK, borderRadius: PUCK / 2 },
  dot: { position: 'absolute', bottom: 9, width: 5, height: 5, borderRadius: 2.5 },
});
