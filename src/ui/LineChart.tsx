import { Canvas, Circle, DashPathEffect, Line, Path, Skia, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { DotNumber } from './DotNumber';
import { Spoken, useSpoken } from './spoken';
import { Text } from './Text';

type Props = {
  data: number[];
  /** a dashed reference line (a plan) on the same x axis; may run past `data` */
  plan?: number[];
  /** x-axis labels, spread evenly under the chart (e.g. first / middle / last day) */
  xLabels?: string[];
  height?: number;
  format?: (n: number) => string;
  accessibilityLabel: string;
};

const GRID_LINES = 3;
const PAD_TOP = 36; // room for the scrub readout
const PAD_X = 6; // the end dot must not be clipped by the canvas edge

/**
 * Hand-drawn Skia line chart: a 2.5 px ink line ending in a red dot, dashed horizontal grid only,
 * no border or legend. Drag to scrub: a vertical rule and the value in Doto.
 */
export function LineChart({
  data,
  plan = [],
  xLabels,
  height = 160,
  format = String,
  accessibilityLabel,
}: Props) {
  const { c } = useTheme();
  const spoken = useSpoken(accessibilityLabel, 'image');
  const [width, setWidth] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);

  const lo = Math.min(...data, ...plan);
  const hi = Math.max(...data, ...plan);
  const points = Math.max(data.length, plan.length);
  const pad = (hi - lo || 1) * 0.15;
  const min = lo - pad;
  const max = hi + pad;

  const plotH = height - PAD_TOP;
  const x = (i: number) =>
    points < 2 ? width / 2 : PAD_X + (i / (points - 1)) * (width - PAD_X * 2);
  const y = (v: number) => PAD_TOP + plotH - ((v - min) / (max - min)) * plotH;

  // React Compiler memoises this; a few dozen points are cheap anyway
  const builder = Skia.PathBuilder.Make();
  data.forEach((v, i) => (i === 0 ? builder.moveTo(x(i), y(v)) : builder.lineTo(x(i), y(v))));
  const path = builder.detach();
  const planBuilder = Skia.PathBuilder.Make();
  plan.forEach((v, i) =>
    i === 0 ? planBuilder.moveTo(x(i), y(v)) : planBuilder.lineTo(x(i), y(v)),
  );
  const planPath = planBuilder.detach();

  const indexAt = (px: number) =>
    Math.max(0, Math.min(data.length - 1, Math.round((px / Math.max(width, 1)) * (points - 1))));
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6]) // horizontal drags scrub; vertical ones keep scrolling the page
    .failOffsetY([-10, 10])
    .onStart((e) => setScrub(indexAt(e.x)))
    .onUpdate((e) => setScrub(indexAt(e.x)))
    .onFinalize(() => setScrub(null));

  const gridYs = Array.from(
    { length: GRID_LINES },
    (_, i) => PAD_TOP + (plotH / (GRID_LINES - 1)) * i,
  );

  return (
    <View {...spoken}>
      <GestureDetector gesture={pan}>
        <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <Canvas style={StyleSheet.absoluteFill}>
              {gridYs.map((gy) => (
                <Line
                  key={gy}
                  p1={vec(0, gy)}
                  p2={vec(width, gy)}
                  color={c.dotOff}
                  strokeWidth={1.5}
                >
                  <DashPathEffect intervals={[4, 5]} />
                </Line>
              ))}
              {plan.length > 1 && (
                <Path path={planPath} style="stroke" strokeWidth={2} color={c.ink2}>
                  <DashPathEffect intervals={[6, 6]} />
                </Path>
              )}
              <Path
                path={path}
                style="stroke"
                strokeWidth={2.5}
                strokeJoin="round"
                strokeCap="round"
                color={c.ink}
              />
              <Circle
                cx={x(data.length - 1)}
                cy={y(data[data.length - 1])}
                r={4.5}
                color={c.alert}
              />
              {scrub !== null && (
                <Line
                  p1={vec(x(scrub), PAD_TOP - 4)}
                  p2={vec(x(scrub), height)}
                  color={c.ink}
                  strokeWidth={1.5}
                />
              )}
            </Canvas>
          )}
          {scrub !== null && (
            <View
              pointerEvents="none"
              style={[
                styles.readout,
                { left: Math.min(Math.max(x(scrub) - 40, 0), Math.max(width - 80, 0)) },
              ]}
            >
              {/* the chart's label speaks for it */}
              <Spoken value>
                <DotNumber value={format(data[scrub])} size={24} />
              </Spoken>
            </View>
          )}
        </View>
      </GestureDetector>
      {xLabels?.length ? (
        <View style={styles.axis}>
          {xLabels.map((l, i) => (
            <Text key={i} variant="label" color="ink2">
              {l}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { position: 'absolute', top: 0, width: 80, alignItems: 'center' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
});
