import type { Icon } from 'phosphor-react-native';
import { Children, Fragment, type ReactNode, useRef, useState } from 'react';
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
  type SwipeableProps,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Svg, { Line } from 'react-native-svg';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Spoken } from './spoken';
import { Text } from './Text';

/** Loaded by the first swipe: most screens have rows, few ever need Skia for one. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadGoo = () => (require('./GooSwipe') as typeof import('./GooSwipe')).GooSwipe;

/** how far a row slides right when open, and how far it must be when let go to complete */
const COMPLETE_OPEN = 96;
const COMPLETE_ARM = 72;
/** a swipe can't start in this strip: Android's back gesture owns the left edge of the screen */
const EDGE = 48;
/** a right swipe must be this clearly sideways (default 10), or it is the list scrolling */
const COMPLETE_SLOP = 18;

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
export type SwipeComplete = { label: string; onComplete: () => void };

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
  /** done by swiping right */
  complete?: SwipeComplete;
  /**
   * A control left of the row's press area that slides along with it (a tick box). Such a row may
   * lose `complete` mid-swipe, when that finished it: it still slides shut by itself.
   */
  before?: ReactNode;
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
  complete,
  before,
  subtitleColor = 'ink2',
  accessibilityLabel,
}: RowProps) {
  const { c } = useTheme();
  const swipe = useRef<SwipeableMethods>(null);
  const [swiping, setSwiping] = useState(false);
  /** this swipe has completed; the next one from a closed row may again */
  const completed = useRef(false);

  const swipeable = !!(actions?.length || complete || before);

  const label =
    accessibilityLabel ??
    [title, subtitle, typeof trailing === 'string' && trailing].filter(Boolean).join(', ');
  // opaque only when it has to cover swipe actions, so rows also sit on tiles
  const cover = swipeable ? { backgroundColor: c.bg } : null;
  const style = [styles.row, cover];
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
  const menu = [
    ...(complete ? [{ label: complete.label, onPress: complete.onComplete }] : []),
    ...(actions ?? []),
  ];
  const a11yActions = {
    accessibilityLabel: label,
    accessibilityActions: menu.length
      ? menu.map((a) => ({ name: a.label, label: a.label }))
      : undefined,
    onAccessibilityAction: (e: AccessibilityActionEvent) =>
      menu.find((a) => a.label === e.nativeEvent.actionName)?.onPress(),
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

  if (!swipeable) return body;

  const swipeRight: SwipeableProps | null =
    complete || before
      ? {
          enabled: !!(complete || actions?.length),
          hitSlop: { left: -EDGE },
          dragOffsetFromLeft: COMPLETE_SLOP,
          leftThreshold: COMPLETE_ARM,
          overshootLeft: false,
          // Runs on every render, and its width is measured as a drag starts: so the space is always
          // there, the liquid only during a swipe.
          renderLeftActions: (_progress, translation) => {
            if (!swiping) return complete ? <View style={styles.completeSpace} /> : null;
            const GooSwipe = loadGoo();
            return (
              <GooSwipe
                translation={translation}
                width={COMPLETE_OPEN}
                arm={COMPLETE_ARM}
                onArm={() => {
                  // a flick completes before it gets here, with its own haptic
                  if (!completed.current) haptics.tap();
                }}
              />
            );
          },
          // either way: the finger may turn round, and this fires once per drag
          onSwipeableOpenStartDrag: () => {
            completed.current = false;
            setSwiping(!!complete);
          },
          // On release, not when the row has settled: the task may leave the list before that, and a
          // second touch would cancel it.
          onSwipeableWillOpen: (direction) => {
            // the actions are open: swiping back from them only closes them, so no liquid
            if (direction !== SwipeDirection.RIGHT) return setSwiping(false);
            if (completed.current) return;
            completed.current = true;
            complete?.onComplete();
          },
          // still here (it stays in the list, or it could not be saved): slide shut
          onSwipeableOpen: (direction) => {
            if (direction === SwipeDirection.RIGHT) swipe.current?.close();
          },
          onSwipeableClose: () => setSwiping(false),
        }
      : null;

  return (
    <ReanimatedSwipeable
      ref={swipe}
      friction={1.6}
      rightThreshold={36}
      overshootRight={false}
      {...swipeRight}
      renderRightActions={() =>
        actions?.length ? (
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
        ) : null
      }
    >
      {before ? (
        <View style={[styles.line, cover]}>
          {before}
          <View style={styles.fill}>{body}</View>
        </View>
      ) : (
        body
      )}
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
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  fill: { flex: 1 },
  completeSpace: { width: COMPLETE_OPEN },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 8 },
  action: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
