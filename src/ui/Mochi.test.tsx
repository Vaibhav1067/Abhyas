import { render, screen } from '@testing-library/react-native';

import { MOCHI_POSES } from '@/domain/mochi';
import { strings } from '@/strings';

import { Mochi } from './Mochi';

it.each(MOCHI_POSES)('%s is spoken once, as one label', async (pose) => {
  await render(<Mochi pose={pose} />);
  const caption = strings.widgets.mochi[pose];
  expect(screen.getAllByRole('image')).toHaveLength(1);
  expect(screen.getByLabelText(strings.widgets.mochiLabel(caption))).toBeTruthy();
  expect(screen.getByText(caption)).toBeTruthy();
});
