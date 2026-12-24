import { PixelRatio, StyleSheet, View } from 'react-native';

import type { BriefPart } from '@/domain/today';
import { type ColorTokens, maxFontScale, space } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui/Text';

type Tone = NonNullable<BriefPart['tone']>;

/** Tile colours, not liquid ones: in Night the chips stay grey like the tiles they speak for. */
const CHIP: Record<Tone, { fill: keyof ColorTokens; on: keyof ColorTokens }> = {
  session: { fill: 'sessionTile', on: 'onSession' },
  protein: { fill: 'proteinTile', on: 'onTile' },
  dsa: { fill: 'dsaTile', on: 'onTile' },
  task: { fill: 'inkTile', on: 'onInkTile' },
  habit: { fill: 'habitTile', on: 'onTile' },
};

/** A space in the `verb` style: 0.223 em of 17 px, less the letter spacing. */
const WORD_SPACE = 3.5;

/**
 * Splits the parts at spaces into the pieces a line may break between. A chip stays whole, and
 * punctuation stays glued to what it follows, so it never starts a line.
 */
export function briefWords(parts: readonly BriefPart[]): BriefPart[][] {
  const words: BriefPart[][] = [[]];
  for (const part of parts) {
    if (part.tone) {
      words[words.length - 1].push(part);
      continue;
    }
    part.text.split(' ').forEach((text, i) => {
      if (i) words.push([]);
      if (text) words[words.length - 1].push({ text });
    });
  }
  return words.filter((w) => w.length);
}

/**
 * The brief as a sentence with chips in it. Android can't pad or round a background on nested text,
 * so every word is its own view in a wrapping row; it is still spoken as one sentence.
 */
export function BriefLine({ parts }: { parts: readonly BriefPart[] }) {
  const { c } = useTheme();
  const columnGap = WORD_SPACE * Math.min(PixelRatio.getFontScale(), maxFontScale);
  return (
    <View
      style={[styles.line, { columnGap }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={parts.map((p) => p.text).join('')}
    >
      {briefWords(parts).map((word, i) => (
        <View key={i} style={styles.word}>
          {word.map(({ text, tone }, j) =>
            tone ? (
              <View key={j} style={[styles.chip, { backgroundColor: c[CHIP[tone].fill] }]}>
                <Text variant="verb" color={CHIP[tone].on}>
                  {text}
                </Text>
              </View>
            ) : (
              <Text key={j} variant="verb" style={styles.plain}>
                {text}
              </Text>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

/** The same above and below chips and plain words, so they share a baseline. */
const PAD_Y = 2;

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    rowGap: space.xxs,
    marginTop: space.xs,
  },
  word: { flexDirection: 'row', alignItems: 'flex-end', maxWidth: '100%' },
  // a very long day name wraps inside its chip
  chip: { flexShrink: 1, paddingVertical: PAD_Y, paddingHorizontal: space.xs, borderRadius: 12 },
  plain: { paddingVertical: PAD_Y },
});
