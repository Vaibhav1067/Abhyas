import type { JSX } from 'react';

import type { WidgetName, WidgetProps } from '../types';
import { chronograph } from './chronograph';
import { climb } from './climb';
import { glass } from './glass';
import { proteinDial } from './proteinDial';
import { quickPad } from './quickPad';
import { rituals } from './rituals';

type Draw = (props: WidgetProps) => JSX.Element;

/** Each drawing with the smallest width it is laid out for; a launcher can report 0 dp at first. */
const WIDGETS: Record<WidgetName, [Draw, number]> = {
  ProteinDial: [proteinDial, 90],
  Chronograph: [chronograph, 200],
  Rituals: [rituals, 200],
  Climb: [climb, 90],
  Glass: [glass, 40],
  QuickPad: [quickPad, 90],
};
const MIN_HEIGHT = 90;

export function draw(name: WidgetName, props: WidgetProps): JSX.Element {
  const [widget, minWidth] = WIDGETS[name];
  return widget({
    ...props,
    width: Math.max(minWidth, props.width),
    height: Math.max(MIN_HEIGHT, props.height),
  });
}
