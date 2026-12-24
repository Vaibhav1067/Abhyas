import { render, screen } from '@testing-library/react-native';

import { briefParts } from '@/domain/today';

import { BriefLine, briefWords } from './BriefLine';

const parts = briefParts({
  session: { day: 'Push' },
  proteinLeftG: 28,
  dsa: { left: 2, reviews: 1, solvedToday: 0 },
  due: null,
  habitsLeft: null,
});

it('breaks only at spaces: chips stay whole and punctuation stays with its word', () => {
  expect(briefWords(parts).map((w) => w.map((p) => p.text).join('|'))).toEqual([
    'Push day|.',
    '28 g of protein',
    'to',
    'go.',
    'Two problems|,',
    'one review|.',
  ]);
  expect(briefWords([{ text: 'A clear day.' }])).toHaveLength(3);
});

it('is spoken once, as the plain sentence', async () => {
  await render(<BriefLine parts={parts} />);
  expect(
    screen.getByLabelText('Push day. 28 g of protein to go. Two problems, one review.'),
  ).toBeTruthy();
  expect(screen.getByText('28 g of protein')).toBeTruthy();
});
