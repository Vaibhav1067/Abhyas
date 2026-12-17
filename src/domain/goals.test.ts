import {
  goalDefaults,
  goalsFormLenient,
  goalsFormSchema,
  goalsFormValues,
  isDayKey,
  profileFromForm,
  suggestProteinGoal,
  targetsFromProfile,
  targetsOn,
} from './goals';

describe('suggestProteinGoal', () => {
  it('is weight × factor, rounded to whole grams', () => {
    expect(suggestProteinGoal(70, 1.6)).toBe(112);
    expect(suggestProteinGoal(72.5, 1.6)).toBe(116);
    expect(suggestProteinGoal(80, 2.2)).toBe(176);
  });
  it('is null without a usable weight', () => {
    expect(suggestProteinGoal(null, 1.6)).toBeNull();
    expect(suggestProteinGoal(0, 1.6)).toBeNull();
    expect(suggestProteinGoal(Number.NaN, 1.6)).toBeNull();
  });
});

describe('isDayKey', () => {
  it('accepts real days, including 29 Feb in a leap year', () => {
    expect(isDayKey('2027-05-01')).toBe(true);
    expect(isDayKey('2028-02-29')).toBe(true);
  });
  it('rejects impossible or malformed days', () => {
    expect(isDayKey('2027-02-29')).toBe(false);
    expect(isDayKey('2027-13-01')).toBe(false);
    expect(isDayKey('2027-5-1')).toBe(false);
    expect(isDayKey('soon')).toBe(false);
  });
});

describe('goals form', () => {
  const base = goalsFormValues(undefined, { proteinFactor: 1.6, dsaSolvedBefore: 0 });

  it('defaults round-trip through the schema', () => {
    const r = goalsFormSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(profileFromForm(r.data)).toEqual({
        name: null,
        bodyWeightKg: null,
        ...goalDefaults,
      });
    }
  });

  it('parses typed numbers and keeps decimals on body weight', () => {
    const r = goalsFormSchema.parse({
      ...base,
      name: ' Vaibhav ',
      bodyWeightKg: '72.5',
      proteinGoalG: ' 130 ',
    });
    expect(r.name).toBe('Vaibhav');
    expect(r.bodyWeightKg).toBe(72.5);
    expect(r.proteinGoalG).toBe(130);
  });

  it.each([
    ['proteinGoalG', '12'],
    ['proteinGoalG', '120.5'],
    ['proteinGoalG', ''],
    ['waterGoalMl', 'lots'],
    ['dsaTarget', '0'],
    ['dsaTargetDate', '2027-02-30'],
    ['bodyWeightKg', '5'],
  ])('rejects %s = %j', (field, value) => {
    expect(goalsFormSchema.safeParse({ ...base, [field]: value }).success).toBe(false);
  });
});

describe('daily targets', () => {
  it('fills goals the profile has not set with defaults', () => {
    expect(targetsFromProfile({ proteinGoalG: 140, waterGoalMl: null })).toEqual({
      proteinGoalG: 140,
      waterGoalMl: goalDefaults.waterGoalMl,
      dsaTarget: goalDefaults.dsaTarget,
    });
    expect(targetsFromProfile(undefined).proteinGoalG).toBe(goalDefaults.proteinGoalG);
  });

  const snaps = [
    { day: '2026-12-01', proteinGoalG: 100 },
    { day: '2026-12-20', proteinGoalG: 140 },
    { day: '2026-12-10', proteinGoalG: 120 },
  ];
  it('uses the day’s own snapshot', () => {
    expect(targetsOn(snaps, '2026-12-10')?.proteinGoalG).toBe(120);
  });
  it('carries the previous goal across days the app was not opened, even across a month', () => {
    expect(targetsOn(snaps, '2026-12-15')?.proteinGoalG).toBe(120);
    expect(targetsOn(snaps, '2027-01-03')?.proteinGoalG).toBe(140);
  });
  it('uses the earliest snapshot before the first one, and nothing with no snapshots', () => {
    expect(targetsOn(snaps, '2026-11-01')?.proteinGoalG).toBe(100);
    expect(targetsOn([], '2026-12-01')).toBeUndefined();
  });
});

describe('goalsFormLenient', () => {
  const fallback = goalsFormValues(undefined, { proteinFactor: 1.6, dsaSolvedBefore: 0 });
  it('keeps valid fields and replaces only the invalid ones with the fallback', () => {
    const v = goalsFormLenient(
      { ...fallback, name: 'Vee', proteinGoalG: '120g', dsaTarget: '300' },
      fallback,
    );
    expect(v.name).toBe('Vee');
    expect(v.dsaTarget).toBe(300);
    expect(v.proteinGoalG).toBe(goalDefaults.proteinGoalG);
  });
});
