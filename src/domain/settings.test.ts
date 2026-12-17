import { formatMinutes, readSetting, readSettings, settingDefaults, tabVisible } from './settings';

describe('readSettings', () => {
  it('returns defaults for an empty table', () => {
    expect(readSettings([])).toEqual(settingDefaults);
  });

  it('falls back per key when a stored value is malformed', () => {
    const s = readSettings([
      { key: 'theme', value: 'purple' },
      { key: 'macros', value: true },
      { key: 'dsaSolvedBefore', value: -3 },
    ]);
    expect(s.theme).toBe('system');
    expect(s.macros).toBe(true);
    expect(s.dsaSolvedBefore).toBe(0);
  });

  it('ignores unknown keys', () => {
    expect(readSettings([{ key: 'weather', value: 'on' }])).toEqual(settingDefaults);
  });

  it('merges an object saved by an older version over the new defaults', () => {
    const { water: _drop, ...older } = settingDefaults.notifications;
    const stored = { ...older, morning: { on: false, at: 420 } };
    const n = readSetting('notifications', stored);
    expect(n.morning).toEqual({ on: false, at: 420 });
    expect(n.water).toEqual(settingDefaults.notifications.water);
  });

  it('rejects an out-of-range reminder time', () => {
    const bad = { ...settingDefaults.notifications, dsa: { on: true, at: 1440 } };
    expect(readSetting('notifications', bad)).toEqual(settingDefaults.notifications);
  });
});

describe('tabVisible', () => {
  const all = settingDefaults.modules;
  it('Today is always shown', () => {
    expect(tabVisible('index', { ...all, gym: false, protein: false, dsa: false })).toBe(true);
  });
  it('hides a tab with its module', () => {
    expect(tabVisible('train', { ...all, gym: false })).toBe(false);
    expect(tabVisible('fuel', { ...all, protein: false })).toBe(false);
    expect(tabVisible('code', { ...all, dsa: false })).toBe(false);
  });
  it('Plan hides only when habits and deadlines are both off', () => {
    expect(tabVisible('plan', { ...all, habits: false })).toBe(true);
    expect(tabVisible('plan', { ...all, deadlines: false })).toBe(true);
    expect(tabVisible('plan', { ...all, habits: false, deadlines: false })).toBe(false);
  });
});

it('formatMinutes pads hours and minutes', () => {
  expect(formatMinutes(0)).toBe('00:00');
  expect(formatMinutes(23 * 60 + 30)).toBe('23:30');
  expect(formatMinutes(7 * 60 + 5)).toBe('07:05');
});
