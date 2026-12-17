import type { Icon } from 'phosphor-react-native';
import { Children, Fragment, type ReactNode, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Svg, { Line } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

/**
 * List separator: a dashed 2 px rule in Paper (printed, scrapbook), a 1 px #222 hairline in
 * Night. Also the FlatList ItemSeparatorComponent.
 */
export function Separator() {
  const { c, name } = useTheme();
  if (name === 'night') return <View style={[styles.hairline, { backgroundColor: c.separator }]} />;
  return (
    <Svg height={2} width="100%">
      <Line
        x1="0"
        y1="1"
        x2="100%"
        y2="1"
        stroke={c.separator}
        strokeWidth={2}
        strokeDasharray="5 5"
      />
    </Svg>
  );
}

/** Separated list for short, bounded lists (Today sections, meals). Long lists use FlatList. */
export function HairlineList({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  return (
    <View>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <Separator />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export type SwipeAction = { icon: Icon; label: string; onPress: () => void };

type RowProps = {
  title: string;
  subtitle?: string;
  icon?: Icon;
  /** right side: a string renders as a right-aligned tabular label */
  trailing?: ReactNode;
  /** left side, before the title (e.g. a Doto countdown) */
  leading?: ReactNode;
  onPress?: () => void;
  /** revealed by swiping left */
  actions?: SwipeAction[];
  subtitleColor?: keyof ColorTokens;
};

/** A 56 px list row: optional bold icon or leading slot, title (+ subtitle), trailing value. */
export function Row({
  title,
  subtitle,
  icon: Glyph,
  trailing,
  leading,
  onPress,
  actions,
  subtitleColor = 'ink2',
}: RowProps) {
  const { c } = useTheme();
  const swipe = useRef<SwipeableMethods>(null);

  const body = (
    <PressableScale
      disabled={!onPress}
      onPress={onPress}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      // opaque only when it has to cover swipe actions, so rows also sit on tiles
      style={[styles.row, actions?.length ? { backgroundColor: c.bg } : null]}
    >
      {leading}
      {Glyph && <Glyph size={22} weight="bold" color={c.ink} />}
      <View style={styles.text}>
        <Text variant="body" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color={subtitleColor} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof trailing === 'string' ? (
        <Text variant="label" color="ink2" tabular>
          {trailing}
        </Text>
      ) : (
        trailing
      )}
    </PressableScale>
  );

  if (!actions?.length) return body;

  return (
    <ReanimatedSwipeable
      ref={swipe}
      friction={1.6}
      rightThreshold={36}
      overshootRight={false}
      renderRightActions={() => (
        <View style={styles.actions}>
          {actions.map(({ icon: ActionIcon, label, onPress: run }) => (
            <PressableScale
              key={label}
              accessibilityLabel={label}
              onPress={() => {
                swipe.current?.close();
                run();
              }}
              style={[styles.action, { backgroundColor: c.cta }]}
            >
              <ActionIcon size={22} weight="bold" color={c.onCta} />
            </PressableScale>
          ))}
        </View>
      )}
    >
      {body}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  hairline: { height: StyleSheet.hairlineWidth },
  row: {
    minHeight: 58,
    paddingHorizontal: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  text: { flex: 1, gap: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 8 },
  action: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
