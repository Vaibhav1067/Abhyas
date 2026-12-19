import type { ComponentType } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, font, maxFontScale, space } from '@/theme/tokens';

import { Text } from './Text';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  /** unit shown inside the field, e.g. "kg" */
  suffix?: string;
  /** shown under the field in the alert colour */
  error?: string;
  hint?: string;
  /** inside a bottom sheet pass BottomSheetTextInput, so the sheet moves above the keyboard */
  input?: ComponentType<TextInputProps>;
  /** box fill; on a `tile` surface pass `tileHi` so the box still shows */
  boxTone?: keyof ColorTokens;
};

/** A labelled text input on a neutral tile. */
export function Field({
  label,
  suffix,
  error,
  hint,
  input: Input = TextInput,
  boxTone = 'tile',
  ...input
}: Props) {
  const { c } = useTheme();
  return (
    <View style={styles.wrap}>
      <Text variant="label" color="ink2">
        {label}
      </Text>
      <View
        style={[
          styles.box,
          { backgroundColor: c[boxTone], borderColor: error ? c.alert : c[boxTone] },
        ]}
      >
        <Input
          accessibilityLabel={label}
          placeholderTextColor={c.ink2}
          selectionColor={c.accent}
          cursorColor={c.ink}
          maxFontSizeMultiplier={maxFontScale}
          style={[styles.input, { color: c.ink }]}
          {...input}
        />
        {suffix ? (
          <Text variant="body" color="ink2">
            {suffix}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="alertText" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="ink2">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  box: {
    minHeight: 54,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 2,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  input: { flex: 1, fontFamily: font.ui, fontSize: 17, paddingVertical: 12 },
});
