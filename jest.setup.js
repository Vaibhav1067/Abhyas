/* global jest */
// Pin every test to the user's zone (Asia/Kolkata, UTC+5:30, no DST); Node re-reads TZ at runtime.
process.env.TZ = 'Asia/Kolkata';

// jest-expo's native mock returns undefined; Node's crypto gives real v4 UUIDs for DB tests.
jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));

// Component tests: Reanimated has no UI thread in Jest, and its own mock boots the native module
// under jest-expo's native preset. This stand-in covers what src/ui uses: values set at once,
// reduce-motion on, layout animations as no-ops.
jest.mock('react-native-reanimated', () => {
  const RN = require('react-native');
  const same = (v) => v;
  const layout = { springify: () => layout, duration: () => layout, delay: () => layout };
  const useSharedValue = (initial) => {
    const s = {
      value: initial,
      get: () => s.value,
      set: (v) => void (s.value = v),
      modify: (fn) => void (s.value = fn(s.value)),
    };
    return s;
  };
  const Animated = {
    View: RN.View,
    Text: RN.Text,
    ScrollView: RN.ScrollView,
    createAnimatedComponent: same,
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue,
    makeMutable: useSharedValue,
    useAnimatedReaction: () => {},
    useAnimatedScrollHandler: () => () => {},
    useFrameCallback: () => ({ setActive: () => {} }),
    useAnimatedStyle: (fn) => fn(),
    useDerivedValue: (fn) => ({ value: fn(), get: fn }),
    useReducedMotion: () => true,
    withSpring: same,
    withTiming: same,
    withRepeat: same,
    withDelay: (_ms, a) => a,
    withSequence: (...a) => a[a.length - 1],
    cancelAnimation: () => {},
    runOnJS: same,
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    Easing: new Proxy({}, { get: () => () => same }),
    FadeIn: layout,
    FadeOut: layout,
    FadeInDown: layout,
    FadeInRight: layout,
    FadeOutDown: layout,
    LinearTransition: layout,
  };
});

// Its worklets have no second thread to go to either.
jest.mock('react-native-worklets', () => {
  const now = (fn, ...args) => void fn(...args);
  return { scheduleOnRN: now, scheduleOnUI: now };
});

// Every screen is the one in front; a test that needs otherwise overrides the mock. (The real hook
// throws outside a route tree.)
jest.mock('@/ui/useFocused', () => {
  const useFocused = jest.fn(() => true);
  return {
    useFocused,
    StageContext: require('react').createContext(true),
    useIdleMotion: () => useFocused() && !require('react-native-reanimated').useReducedMotion(),
  };
});
