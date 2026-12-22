import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { HABIT_ICONS, HABIT_TONES, iconKey, toneKey } from '../look';

type Props = {
  icon: string | null;
  tone: string | null;
  size?: number;
  /** on a coloured surface: a neutral disc, so a pink habit still shows on pink */
  onTile?: boolean;
};

/** The habit's icon on a disc of its colour. Decorative: the name is always next to it. */
export function HabitIcon({ icon, tone, size = 40, onTile }: Props) {
  const { c } = useTheme();
  const Glyph = HABIT_ICONS[iconKey(icon)];
  const [fill, on] = onTile ? (['tile', 'ink'] as const) : HABIT_TONES[toneKey(tone)];
  return (
    <View
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c[fill] },
      ]}
    >
      <Glyph size={size * 0.55} weight="bold" color={c[on]} />
    </View>
  );
}

const styles = StyleSheet.create({ disc: { alignItems: 'center', justifyContent: 'center' } });
