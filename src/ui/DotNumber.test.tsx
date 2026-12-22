import { render, screen } from '@testing-library/react-native';
import { PixelRatio, StyleSheet } from 'react-native';

import { DotNumber } from './DotNumber';

it.each([1, 1.3, 2])(
  'rolls by exactly the height of a drawn digit at font scale %s',
  async (scale) => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale);
    await render(<DotNumber value={2} size={40} />);
    const digit = screen.getByText('2', { includeHiddenElements: true });
    const { fontSize, lineHeight } = StyleSheet.flatten(digit.props.style);
    expect(fontSize).toBeCloseTo(40 * Math.min(scale, 1.3));
    // the system must not scale it again
    expect(digit.props.allowFontScaling).toBe(false);
    const strip = StyleSheet.flatten(digit.parent?.props.style);
    expect(strip.transform).toEqual([{ translateY: -2 * lineHeight }]);
  },
);
