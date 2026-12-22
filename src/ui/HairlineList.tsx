import type { Icon } from 'phosphor-react-native';
import { Children, Fragment, type ReactNode, useRef } from 'react';
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Svg, { Line } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Spoken } from './spoken';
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
  /** replaces "title, subtitle, trailing"; needed when `trailing` is a component that shows a value */
  accessibilityLabel?: string;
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
  accessibilityLabel,
}: RowProps) {
  const { c } = useTheme();
  const swipe = useRef<SwipeableMethods>(null);

  const label =
    accessibilityLabel ??
    [title, subtitle, typeof trailing === 'string' && trailing].filter(Boolean).join(', ');
  // opaque only when it has to cover swipe actions, so rows also sit on tiles
  const style = [styles.row, actions?.length ? { backgroundColor: c.bg } : null];
  const content = (
    <>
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
    </>
  );
  // a screen reader can't swipe a row open, so the same actions sit in its actions menu
  const a11yActions = {
    accessibilityLabel: label,
    accessibilityActions: actions?.map((a) => ({ name: a.label, label: a.label })),
    onAccessibilityAction: (e: AccessibilityActionEvent) =>
      actions?.find((a) => a.label === e.nativeEvent.actionName)?.onPress(),
  };
  const body = onPress ? (
    <PressableScale onPress={onPress} {...a11yActions} style={style}>
      {content}
    </PressableScale>
  ) : (
    // plain text, not a disabled button; controls in `trailing` keep their own focus
    <View accessible {...a11yActions} style={style}>
      <Spoken value>{content}</Spoken>
    </View>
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
