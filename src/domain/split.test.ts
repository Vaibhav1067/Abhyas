import {
  addRotationDay,
  applyPreset,
  MAX_ROTATION_DAYS,
  orderedDays,
  PRESETS,
  presetSplit,
  splitProblem,
  trainingDaysPerWeek,
  withMode,
} from './split';

describe('presets', () => {
  it.each(PRESETS.map((p) => p.key))('%s is a valid split', (key) => {
    expect(splitProblem(presetSplit(key))).toBeNull();
  });

  it('PPL ×2 trains six days with Sunday off', () => {
    const s = presetSplit('ppl');
    expect(trainingDaysPerWeek(s)).toBe(6);
    expect(s.days.find((d) => d.weekday === 7)?.kind).toBe('rest');
  });
});

describe('withMode', () => {
  it('fixed → rotation keeps the days in order without weekdays', () => {
    const r = withMode(presetSplit('upperLower'), 'rotation');
    expect(r.days).toHaveLength(7);
    expect(r.days.every((d) => d.weekday === null)).toBe(true);
    expect(splitProblem(r)).toBeNull();
  });

  it('rotation → fixed pads a short cycle with rest days', () => {
    const f = withMode(presetSplit('pplRotation'), 'fixed_weekdays');
    expect(f.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(f.days.slice(4).every((d) => d.kind === 'rest')).toBe(true);
    expect(splitProblem(f)).toBeNull();
  });

  it('rotation → fixed drops days past Sunday', () => {
    let r = presetSplit('pplRotation');
    for (let i = 0; i < 6; i++) r = addRotationDay(r);
    expect(withMode(r, 'fixed_weekdays').days).toHaveLength(7);
  });
});

describe('splitProblem', () => {
  it('needs at least one training day', () => {
    const s = presetSplit('fullBody');
    expect(splitProblem({ ...s, days: s.days.map((d) => ({ ...d, kind: 'rest' as const })) })).toBe(
      'noWorkoutDay',
    );
  });
  it('needs a name on every day', () => {
    const s = presetSplit('bro');
    s.days[0] = { ...s.days[0], name: '  ' };
    expect(splitProblem(s)).toBe('dayName');
  });
  it('fixed mode needs each weekday exactly once', () => {
    const s = presetSplit('bro');
    s.days[6] = { ...s.days[6], weekday: 1 };
    expect(splitProblem(s)).toBe('week');
  });
  it('a split needs a name', () => {
    expect(splitProblem({ ...presetSplit('bro'), name: '' })).toBe('noName');
  });
});

describe('rotation', () => {
  it('adding days stops at the cap', () => {
    let r = presetSplit('pplRotation');
    for (let i = 0; i < 20; i++) r = addRotationDay(r);
    expect(r.days).toHaveLength(MAX_ROTATION_DAYS);
  });

  it('averages training days over the cycle', () => {
    // 3 on, 1 off → 5.25 a week → 5
    expect(trainingDaysPerWeek(presetSplit('pplRotation'))).toBe(5);
  });

  it('orderedDays keeps cycle order and sorts a week Mon…Sun', () => {
    const f = presetSplit('bro');
    const shuffled = { ...f, days: [...f.days].reverse() };
    expect(orderedDays(shuffled).map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const r = presetSplit('pplRotation');
    expect(orderedDays(r)).toBe(r.days);
  });
});

describe('applyPreset', () => {
  const saved = {
    ...presetSplit('upperLower'),
    days: presetSplit('upperLower').days.map((d, i) => ({ ...d, id: `d${i}` })),
  };
  it('carries saved day ids over by position', () => {
    const next = applyPreset(saved, 'ppl');
    expect(next.name).toBe(presetSplit('ppl').name);
    expect(next.days.map((d) => d.id)).toEqual(saved.days.map((d) => d.id));
  });
  it('re-tapping the selected preset changes nothing', () => {
    expect(applyPreset(saved, 'upperLower')).toBe(saved);
  });
});
