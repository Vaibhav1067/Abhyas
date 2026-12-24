import { posterSize } from './posterSize';

it('a short name is as tall as the tile allows', () => {
  expect(posterSize('pull', 300, 132)).toBe(132);
});

it('a longer one shrinks to fit its width', () => {
  const size = posterSize('upper body', 300, 132);
  expect(size).toBeLessThan(70);
  expect(size).toBeGreaterThan(50);
  expect(posterSize('upper body', 200, 132)).toBeLessThan(size);
});

it('narrow letters get more room than wide ones', () => {
  expect(posterSize('illfit', 200, 300)).toBeGreaterThan(posterSize('mwmwmw', 200, 300));
});

it('never gets too small to be a poster, nor breaks on an empty name', () => {
  expect(posterSize('chest, shoulders and triceps', 200, 132)).toBe(34);
  expect(posterSize('', 200, 132)).toBe(132);
});

it('leaves room for scripts the font lacks', () => {
  expect(posterSize('पैर दिवस', 300, 300)).toBeLessThan(posterSize('leg days', 300, 300));
});
