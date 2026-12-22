import { Canvas, DashPathEffect, Line, RoundedRect, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { useSpoken } from './spoken';
import { Text } from './Text';

export type Bar = { value: number; goal: number; hit: boolean };

type Props = {
  data: Bar[];
  /** x-axis labels, spread evenly under the chart (e.g. first / last day) */
  xLabels?: string[];
  height?: number;
  accessibilityLabel: string;
};

/**
 * Skia bars against a goal: a bar that reached its goal is lava, the rest ink. Each bar carries
 * its own dashed goal tick, so a goal that changed mid-range draws as steps, not one line.
 */
export function BarChart({ data, xLabels, height = 180, accessibilityLabel }: Props) {
  const { c } = useTheme();
  const spoken = useSpoken(accessibilityLabel, 'image');
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.goal))) * 1.1;
  const slot = data.length ? width / data.length : 0;
  const barW = Math.max(2, slot * 0.62);
  const y = (v: number) => height - (v / max) * height;

  return (
    <View {...spoken}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Canvas style={StyleSheet.absoluteFill}>
            {data.map((d, i) => {
              const x = i * slot + (slot - barW) / 2;
              const top = y(d.value);
              return (
                <RoundedRect
                  key={`b${i}`}
                  x={x}
                  y={top}
                  width={barW}
                  height={Math.max(0, height - top)}
                  r={Math.min(4, barW / 2)}
                  color={d.hit ? c.lava : d.value > 0 ? c.ink : c.dotOff}
                />
              );
            })}
            {data.map((d, i) =>
              d.goal > 0 ? (
                <Line
                  key={`g${i}`}
                  p1={vec(i * slot, y(d.goal))}
                  p2={vec((i + 1) * slot, y(d.goal))}
                  color={c.alert}
                  strokeWidth={2}
                >
                  <DashPathEffect intervals={[4, 3]} />
                </Line>
              ) : null,
            )}
          </Canvas>
        )}
      </View>
      {xLabels?.length ? (
        <View style={styles.axis}>
          {xLabels.map((l, i) => (
            <Text key={`${l}${i}`} variant="label" color="ink2">
              {l}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
});
