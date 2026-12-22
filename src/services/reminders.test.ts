import * as Notifications from 'expo-notifications';

import type { Reminder } from '@/domain/reminders';

import { cancelAllNotifications, onNotificationsChanged } from './notifications';
import { syncReminders } from './reminders';

type Request = Notifications.NotificationRequestInput & { identifier: string };
const mockPending = new Map<string, Request>();

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockPending.values()]),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => void mockPending.delete(id)),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => mockPending.clear()),
  scheduleNotificationAsync: jest.fn(async (r: Request) => {
    mockPending.set(r.identifier, r);
    return r.identifier;
  }),
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
const permission = (granted: boolean) =>
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
    granted,
    canAskAgain: true,
  } as Notifications.NotificationPermissionsStatus);

const reminder = (key: string, title = key): Reminder => ({
  key,
  at: Date.now() + 60_000_000,
  title,
  body: '',
  route: '/',
});
const ids = () => [...mockPending.keys()].sort();

beforeEach(() => {
  jest.useFakeTimers({ now: 1_800_000_000_000 });
  mockPending.clear();
  mockPending.set('timer', {
    identifier: 'timer',
    content: { data: { kind: 'rest' } },
    trigger: null,
  });
  jest.clearAllMocks();
  permission(true);
});
afterEach(() => {
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  jest.useRealTimers();
});

it('schedules only what changed, and never touches a timer', async () => {
  const [a, b] = [reminder('a'), reminder('b')];
  await syncReminders([a, b]);
  expect(ids()).toEqual(['reminder:a', 'reminder:b', 'timer']);
  await syncReminders([a, b]);
  expect(schedule).toHaveBeenCalledTimes(2);
  await syncReminders([{ ...a, title: 'new' }]);
  expect(schedule).toHaveBeenCalledTimes(3);
  expect(ids()).toEqual(['reminder:a', 'timer']);
  expect(mockPending.get('reminder:a')?.content.title).toBe('new');
});

it('runs one at a time and only the newest waiting plan', async () => {
  void syncReminders([reminder('a')]);
  void syncReminders([reminder('b')]);
  await syncReminders([reminder('c')]);
  expect(ids()).toEqual(['reminder:c', 'timer']);
  expect(schedule.mock.calls.map(([r]) => r.identifier)).toEqual(['reminder:a', 'reminder:c']);
});

it('schedules nothing without permission and does not ask; an earlier list is still cleared', async () => {
  await syncReminders([reminder('a')]);
  permission(false);
  await syncReminders([reminder('b')]);
  expect(ids()).toEqual(['timer']);
});

it('recovers after a failed run and after everything was cancelled', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  schedule.mockRejectedValueOnce(new Error('native'));
  const plan = [reminder('a'), reminder('b')];
  await syncReminders(plan);
  expect(warn).toHaveBeenCalled();
  await syncReminders(plan);
  expect(ids()).toEqual(['reminder:a', 'reminder:b', 'timer']);

  const again = jest.fn(() => void syncReminders(plan));
  const off = onNotificationsChanged(again);
  await cancelAllNotifications();
  off();
  await syncReminders(plan);
  expect(again).toHaveBeenCalledTimes(1);
  expect(ids()).toEqual(['reminder:a', 'reminder:b']);
  warn.mockRestore();
});
