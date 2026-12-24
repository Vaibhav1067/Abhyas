import { useCallback, useEffect, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  addMonths,
  LET_GO,
  type MonthKey,
  settle,
  sheetsOn,
  shownMonth,
  turnTo,
} from '@/domain/calendar';
import { haptics } from '@/services/haptics';

/** A page leaves in about 600 ms and lies down without a bounce. */
const TURN = { damping: 17, stiffness: 75, mass: 1 } as const;
/** how far above its ring a page flies before it is gone */
export const LIFT = 150;
/** a flick carries on for this long, in seconds */
const FLICK = 0.15;
/** the share of the width a finger has to cross with reduce motion, when nothing follows it */
const CROSS = 0.2;

/**
 * Which month is up and where the pages are: `pos` runs from place to place (see `Sheets`), pulled by
 * a sideways finger or sprung there by a button, and can be caught or turned round at any point.
 * Reduce motion: the new month is simply there.
 */
export function useTurn(start: MonthKey, width: number) {
  const reduceMotion = useReducedMotion();
  const [sheets, setSheets] = useState(() => sheetsOn(start));
  const { at } = sheets;
  const pos = useSharedValue(0);
  /** the place it rests at or springs to */
  const aim = useSharedValue(0);
  const from = useSharedValue(0);
  const held = useSharedValue(false);

  const rest = useCallback((place: number) => {
    setSheets((s) => (s.at === place ? settle(s) : s));
  }, []);
  const glide = useCallback(
    (to: number, velocity: number) => {
      'worklet';
      aim.set(to);
      pos.set(
        withSpring(to, { ...TURN, velocity }, (finished) => {
          if (finished) scheduleOnRN(rest, to);
        }),
      );
    },
    [aim, pos, rest],
  );

  const go = useCallback(
    (month: MonthKey) =>
      setSheets((s) => (reduceMotion ? settle(turnTo(s, month)) : turnTo(s, month))),
    [reduceMotion],
  );
  const step = useCallback(
    (by: number) =>
      setSheets((s) => {
        const next = turnTo(s, addMonths(shownMonth(s), by));
        return reduceMotion ? settle(next) : next;
      }),
    [reduceMotion],
  );

  // after the sheets are there; a swipe is already on its way
  useEffect(() => {
    if (aim.get() === at) return;
    if (reduceMotion) {
      aim.set(at);
      pos.set(at);
    } else glide(at, 0);
  }, [at, reduceMotion, aim, pos, glide]);

  const tick = useCallback(() => haptics.selection(), []);
  useAnimatedReaction(
    () => Math.floor(pos.get() + 1 - LET_GO),
    (off, was) => {
      if (was !== null && off !== was) scheduleOnRN(tick);
    },
  );

  const reach = Math.max(1, width * 0.9);
  const swipe = Gesture.Pan()
    // clearly sideways, or it is the screen scrolling
    .activeOffsetX([-14, 14])
    .failOffsetY([-10, 10])
    .onStart(() => {
      held.set(true);
      from.set(pos.get());
    })
    .onUpdate((e) => {
      if (reduceMotion) return;
      const to = from.get() - e.translationX / reach;
      pos.set(Math.max(aim.get() - 1, Math.min(aim.get() + 1, to)));
    })
    // also when the system takes the touch away
    .onFinalize((e) => {
      if (!held.get()) return;
      held.set(false);
      const was = aim.get();
      const speed = -(e.velocityX ?? 0) / reach;
      const pulled = -(e.translationX ?? 0) / reach;
      const wanted = reduceMotion
        ? was + (Math.abs(pulled) > CROSS ? Math.sign(pulled) : 0)
        : Math.round(pos.get() + speed * FLICK);
      const to = Math.max(was - 1, Math.min(was + 1, wanted));
      if (!reduceMotion) glide(to, speed);
      if (to !== was) scheduleOnRN(step, to - was);
    });

  return { sheets, month: shownMonth(sheets), pos, swipe, go, step };
}
