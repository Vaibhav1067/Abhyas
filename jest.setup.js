/* global jest */
// Pin every test to the user's zone (Asia/Kolkata, UTC+5:30, no DST); Node re-reads TZ at runtime.
process.env.TZ = 'Asia/Kolkata';

// jest-expo's native mock returns undefined; Node's crypto gives real v4 UUIDs for DB tests.
jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
