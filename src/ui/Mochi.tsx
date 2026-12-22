import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import type { MochiPose } from '@/domain/mochi';
import { MOCHI_BOX, mochiSvg } from '@/domain/mochiArt';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { useSpoken } from './spoken';
import { Text } from './Text';

const SIZE = 56;
const { x, y, size } = MOCHI_BOX;

/** The mascot in today's pose with one short line beside it. Still: it is a footnote, not a tile. */
export function Mochi({ pose }: { pose: MochiPose }) {
  const { c } = useTheme();
  const caption = strings.widgets.mochi[pose];
  const spoken = useSpoken(strings.widgets.mochiLabel(caption), 'image');
  return (
    <View style={styles.row} {...spoken}>
      <SvgXml
        width={SIZE}
        height={SIZE}
        xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${size} ${size}">${mochiSvg(pose, c)}</svg>`}
      />
      <Text variant="caption" color="ink2">
        {caption}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    marginTop: space.md,
  },
});
