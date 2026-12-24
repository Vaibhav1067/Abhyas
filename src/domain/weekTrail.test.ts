import type { Planned, PlanDay } from './schedule';
import { weekTrail } from './weekTrail';

// Monday 21 to Sunday 27 December 2026
const week = [21, 22, 23, 24, 25, 26, 27].map((d) => `2026-12-${d}`);
const [mon, tue, wed, thu, , , sun] = week;
const day = (name: string, kind: PlanDay['kind'] = 'workout'): PlanDay => ({
  id: name,
  name,
  kind,
  weekday: null,
  sortOrder: 0,
});
const push: Planned = { kind: 'day', day: day('Push'), moved: false };
const rest: Planned = { kind: 'rest', day: day('Rest', 'rest') };

describe('weekTrail', () => {
  it('done beats rest, and keeps the name of the day', () => {
    const [first] = weekTrail(week, wed, new Set([mon]), () => rest);
    expect(first).toEqual({ date: mon, name: 'Rest', state: 'done', today: false, linked: false });
  });

  it('marks today whether it is planned, done or a rest', () => {
    const at = (done: string[], plan: Planned) =>
      weekTrail(week, wed, new Set(done), () => plan).filter((d) => d.today);
    expect(at([], push)).toMatchObject([{ date: wed, state: 'planned' }]);
    expect(at([wed], push)).toMatchObject([{ date: wed, state: 'done' }]);
    expect(at([], rest)).toMatchObject([{ date: wed, state: 'rest' }]);
  });

  it('nothing planned, skipped or no split at all reads as rest', () => {
    const plans: Record<string, Planned | null> = {
      [mon]: { kind: 'none' },
      [tue]: { kind: 'skipped', day: day('Pull') },
      [wed]: { kind: 'rest', day: null },
    };
    const trail = weekTrail(week, mon, new Set(), (d) => plans[d] ?? null);
    expect(trail.map((d) => d.state)).toEqual(Array(7).fill('rest'));
    expect(trail.map((d) => d.name)).toEqual(['', 'Pull', '', '', '', '', '']);
  });

  it('links only neighbours that are both done', () => {
    const trail = weekTrail(week, sun, new Set([mon, tue, thu, sun]), () => push);
    expect(trail.map((d) => d.linked)).toEqual([true, false, false, false, false, false, false]);
  });
});
