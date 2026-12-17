import { StyleSheet, Text as RNText } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { font, maxFontScale } from '@/theme/tokens';

import { BentoTile } from './BentoTile';

type Props = {
  /** a handwritten note, lower-case, e.g. "nothing yet — add your first meal →" */
  note: string;
  onPress?: () => void;
  rows?: number;
};

/** A tile with a Marker-font note. No illustrations. */
export function EmptyState({ note, onPress, rows = 2 }: Props) {
  const { c } = useTheme();
  return (
    <BentoTile rows={rows} onPress={onPress} accessibilityLabel={note}>
      <RNText
        maxFontSizeMultiplier={maxFontScale}
        style={[styles.note, { color: c.ink, transform: [{ rotate: '-2deg' }] }]}
      >
        {note}
      </RNText>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: font.marker, fontSize: 22, lineHeight: 30, marginTop: 'auto' },
});
