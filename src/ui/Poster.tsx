import { useState } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, font } from '@/theme/tokens';

import { posterSize } from './posterSize';

/** Air the font leaves before a letter, in ems: taken out, the word lines up with the tile's label. */
const BEARING = 0.05;
/** The part of a letter's height that hangs over the tile's bottom edge: the tail of a "p". */
const CROP = 0.17;

type Props = {
  word: string;
  /** the tallest the letters may get, px */
  max: number;
  /** kept free on the right, for the tile's button */
  aside?: number;
  color?: keyof ColorTokens;
};

/**
 * One word as large as its tile allows, lower-case and cut by the bottom edge like a printed poster.
 * Fills the bottom of a tile that clips (`clip`); the tile speaks for it.
 */
export function Poster({ word, max, aside = 0, color = 'ink' }: Props) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const text = word.toLowerCase();
  const size = posterSize(text, width - aside, max);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.box}
    >
      {width ? (
        <RNText
          // already as large as it can be: the system font size has nothing to add
          allowFontScaling={false}
          numberOfLines={1}
          style={{
            fontFamily: font.uiBold,
            fontSize: size,
            lineHeight: size * 1.2,
            letterSpacing: -size * 0.05,
            marginBottom: -size * CROP,
            marginLeft: -size * BEARING,
            marginRight: aside,
            color: c[color],
          }}
        >
          {text}
        </RNText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, justifyContent: 'flex-end' },
});
