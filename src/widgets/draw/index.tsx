import type { JSX } from 'react';

import type { WidgetName, WidgetProps } from '../types';
import { brief } from './brief';
import { chronograph } from './chronograph';
import { climb } from './climb';
import { ember } from './ember';
import { glass } from './glass';
import { gymWeek } from './gymWeek';
import { heatmap } from './heatmap';
import { mochi } from './mochi';
import { moon } from './moon';
import { nextUp } from './nextUp';
import { proteinDial } from './proteinDial';
import { quickPad } from './quickPad';
import { rituals } from './rituals';

type Draw = (props: WidgetProps) => JSX.Element;

/** Each drawing with the smallest width and height it is laid out for; a launcher can report 0 dp at first. */
const WIDGETS: Record<WidgetName, [Draw, number, number]> = {
  ProteinDial: [proteinDial, 90, 90],
  Chronograph: [chronograph, 200, 90],
  Rituals: [rituals, 200, 90],
  Climb: [climb, 90, 90],
  Glass: [glass, 40, 90],
  QuickPad: [quickPad, 90, 90],
  Brief: [brief, 200, 90],
  Ember: [ember, 40, 40],
  GymWeek: [gymWeek, 200, 40],
  NextUp: [nextUp, 90, 40],
  Moon: [moon, 90, 90],
  Heatmap: [heatmap, 200, 90],
  Mochi: [mochi, 90, 40],
};

export function draw(name: WidgetName, props: WidgetProps): JSX.Element {
  const [widget, minWidth, minHeight] = WIDGETS[name];
  return widget({
    ...props,
    width: Math.max(minWidth, props.width),
    height: Math.max(minHeight, props.height),
  });
}
