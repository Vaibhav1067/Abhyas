import { Canvas, createPicture, Picture } from '@shopify/react-native-skia';
import { getLinkingURL } from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { BAR_LANDS, LANDS, LAUNCH_ENDS, launchFrame } from '@/domain/launch';
import { haptics } from '@/services/haptics';
import { night, paper } from '@/theme/tokens';

import { drawLaunch, launchPaints, launchReach } from './drawLaunch';
import { StageContext } from './useFocused';

/**
 * The start of the app: the logo drops in, its bar lands and is raised, and the camera flies through
 * the a into the app, which is already there underneath. Only on a cold start from the launcher:
 * a widget or a link wants its screen now. Mount it when the app is ready to be shown; it takes the
 * native splash away.
 */
export function LaunchIntro({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [playing, setPlaying] = useState(() => !reduceMotion && !getLinkingURL());
  const open = useSharedValue(playing ? 0 : 1);
  useEffect(() => {
    if (!playing) void SplashScreen.hideAsync();
  }, [playing]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 0.9 + 0.1 * open.get() }] }));

  return (
    <View style={styles.fill}>
      <Animated.View style={[styles.fill, style]}>
        <StageContext value={!playing}>{children}</StageContext>
      </Animated.View>
      {playing ? <Intro open={open} onEnd={() => setPlaying(false)} /> : null}
    </View>
  );
}

type IntroProps = { open: { set: (v: number) => void }; onEnd: () => void };

function Intro({ open, onEnd }: IntroProps) {
  const { width: w, height: h } = useWindowDimensions();
  // the phone's own theme, like the native splash before it; the app underneath has the chosen one
  const c = useColorScheme() === 'dark' ? night : paper;
  const paints = useMemo(() => launchPaints({ plate: c.bg, a: paper.lava, bar: c.ink }), [c]);
  const reach = launchReach(w, h);
  const t = useSharedValue(0);

  const clock = useFrameCallback((f) => {
    // the app is still settling in underneath: a late frame slows the fall, it doesn't skip it
    t.set(t.get() + Math.min(0.042, (f.timeSincePreviousFrame ?? 16) / 1000));
  }, false);
  const drawn = () =>
    // two frames later the plate is on the screen and the native splash can go
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        // its own fade would lie over the logo as it falls
        SplashScreen.setOptions({ duration: 0 });
        void SplashScreen.hideAsync();
        clock.setActive(true);
      }),
    );

  useAnimatedReaction(
    () => t.get(),
    (now, before) => {
      const was = before ?? 0;
      if (was < LANDS && now >= LANDS) scheduleOnRN(haptics.thud);
      if (was < BAR_LANDS && now >= BAR_LANDS) scheduleOnRN(haptics.tap);
      const p = launchFrame(now, 1).through;
      open.set(1 - (1 - p) * (1 - p));
      if (was < LAUNCH_ENDS && now >= LAUNCH_ENDS) scheduleOnRN(onEnd);
    },
  );
  const picture = useDerivedValue(() =>
    createPicture((canvas) => drawLaunch(canvas, w, h, launchFrame(t.get(), reach), paints), {
      width: w,
      height: h,
    }),
  );

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      onLayout={drawn}
    >
      <Canvas style={styles.fill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
