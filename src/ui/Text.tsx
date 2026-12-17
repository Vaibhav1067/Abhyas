import { Text as RNText, type TextProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import {
  type ColorTokens,
  maxFontScale,
  type TypeVariant,
  type as typeScale,
} from '@/theme/tokens';

export type TextColor = keyof ColorTokens;

type Props = TextProps & {
  variant?: TypeVariant;
  color?: TextColor;
  /** live numbers: digits keep their width so they don't jiggle */
  tabular?: boolean;
};

/** The only text primitive: a type-scale variant + a token colour. Labels are tracked caps. */
export function Text({ variant = 'body', color = 'ink', tabular, style, ...rest }: Props) {
  const { c } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale}
      style={[
        typeScale[variant],
        { color: c[color] },
        variant === 'label' && { textTransform: 'uppercase' },
        tabular && { fontVariant: ['tabular-nums'] },
        style,
      ]}
      {...rest}
    />
  );
}

/** A headline whose full stop is in the theme's accent ("Today."). */
export function Headline({
  children,
  variant = 'headline',
  color = 'ink',
}: {
  children: string;
  variant?: TypeVariant;
  color?: TextColor;
}) {
  const body = children.endsWith('.') ? children.slice(0, -1) : children;
  return (
    <Text variant={variant} color={color} accessibilityRole="header">
      {body}
      <Text variant={variant} color="accent">
        .
      </Text>
    </Text>
  );
}
