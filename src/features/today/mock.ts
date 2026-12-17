/**
 * Static fake data for the M1 mocks (Today, Fuel, Code). Replaced by repo hooks in M3–M7.
 * shortcut: hard-coded content; delete once the screens read from the DB.
 */
import { BookOpen, Brain, DeviceMobileSlash, type Icon, Pill } from 'phosphor-react-native';

export const todayMock = {
  date: 'Wed 16 Dec',
  day: 78,
  protein: { value: 92, goal: 120 },
  dsa: { camp: 47, summit: 200 },
  streak: 21,
  session: { meta: 'Push day · 6 ex · 55 min' },
  water: { value: '1.8', litres: 1.8, goal: 3 },
  rituals: { done: 4, total: 8 },
  habits: [
    { title: 'Read 20 pages', icon: BookOpen as Icon, week: 5, done: true },
    { title: 'Creatine, 5 g', icon: Pill as Icon, week: 6, done: true },
    { title: 'Phone away by 23:00', icon: DeviceMobileSlash as Icon, week: 3, done: false },
    { title: '10 min breathing', icon: Brain as Icon, week: 4, done: false },
  ],
  ahead: [
    { title: 'Hostel fee', tag: 'Admin', count: '1', unit: 'day late', overdue: true },
    { title: 'DBMS assignment 3', tag: 'College', count: '5', unit: 'hours', overdue: false },
    { title: 'Mock interview', tag: 'Placement', count: '2', unit: 'days', overdue: false },
  ],
  focusMinutes: 45,
};

export const fuelMock = {
  protein: { value: 92, goal: 120 },
  meals: [
    { time: '08:10', title: 'Oats, whey, banana', grams: 32, best: false },
    { time: '13:30', title: 'Paneer bhurji, 3 rotis', grams: 38, best: true },
    { time: '17:00', title: '2 eggs, toast', grams: 14, best: false },
    { time: '19:45', title: 'Greek yoghurt', grams: 8, best: false },
  ],
};

export const codeMock = {
  camp: 47,
  summit: 200,
  pace: '1.6',
  today: '1/2',
  daysLeft: 136,
  reviewsDue: 1,
};
