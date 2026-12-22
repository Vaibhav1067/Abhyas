import { createContext, use } from 'react';
import type { AccessibilityRole, ViewProps } from 'react-native';

/** True inside a tile, row or button whose own label already says what it shows. */
export const Spoken = createContext(false);

/**
 * Accessibility props for a drawn value (dots, digits, chart, sticker): it speaks for itself, or is
 * hidden where the parent's label already says it. TalkBack would otherwise stop on both.
 */
export function useSpoken(accessibilityLabel: string, role?: AccessibilityRole): ViewProps {
  return use(Spoken)
    ? { accessible: false, importantForAccessibility: 'no-hide-descendants' }
    : { accessible: true, accessibilityLabel, accessibilityRole: role };
}
