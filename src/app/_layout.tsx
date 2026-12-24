import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { AppState, LogBox, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useDatabase } from '@/db/client';
import { useFocusKeeper } from '@/features/focus/useFocusKeeper';
import { useReminderSync } from '@/features/reminders/useReminderSync';
import { ensureTodayTargets, useSettings } from '@/features/settings/repo';
import { runAutoBackup } from '@/services/backup';
import { useUiStore } from '@/store/ui';
import { strings } from '@/strings';
import { fontAssets } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { LaunchIntro } from '@/ui/LaunchIntro';
import { Text } from '@/ui/Text';
import { useWidgetRefresh } from '@/widgets/refresh';

// a widget or notification link can start the app deep inside: Back then leads to the tabs
export const unstable_settings = { anchor: '(tabs)' };

SplashScreen.preventAutoHideAsync();
// @gorhom/bottom-sheet 5.2 passes web-only dependency arrays to Reanimated hooks; harmless on native
LogBox.ignoreLogs(['[Reanimated] Dependencies should only be used on the web']);

/** Snapshot today's goals on open and whenever the app returns (it may have crossed midnight). */
function useTodayTargets() {
  useEffect(() => {
    ensureTodayTargets();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && ensureTodayTargets());
    return () => sub.remove();
  }, []);
}

function Root() {
  const { c } = useTheme();
  const { settings, loaded } = useSettings();
  const setThemePref = useUiStore((s) => s.setThemePref);
  const themeLoaded = useUiStore((s) => s.themeLoaded);
  useTodayTargets();
  useFocusKeeper();
  useEffect(() => {
    if (loaded) setThemePref(settings.theme);
  }, [loaded, settings.theme, setThemePref]);
  // the splash stays up until the stored theme is applied, so a Night user never sees Paper flash
  const ready = loaded && themeLoaded;
  useReminderSync(ready && settings.onboarded);
  useWidgetRefresh();
  const { autoBackup, lastAutoBackupAt, onboarded } = settings;
  useEffect(() => {
    if (loaded) void runAutoBackup({ autoBackup, lastAutoBackupAt, onboarded });
  }, [loaded, autoBackup, lastAutoBackupAt, onboarded]);
  if (!ready) return null;

  return (
    <LaunchIntro>
      <BottomSheetModalProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
          {/* first run: onboarding only; afterwards it is gone (Reset all data brings it back) */}
          <Stack.Protected guard={settings.onboarded}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="fuel" />
            <Stack.Screen name="train" />
            <Stack.Screen name="code" />
            <Stack.Screen name="plan" />
            <Stack.Screen name="insights" />
            <Stack.Screen name="gallery" />
          </Stack.Protected>
          <Stack.Protected guard={!settings.onboarded}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
        </Stack>
      </BottomSheetModalProvider>
    </LaunchIntro>
  );
}

/** Shown instead of the app if migrations or seeding fail: never a blank screen or a silent crash. */
function DbError() {
  const { c } = useTheme();
  return (
    <View style={[styles.fill, styles.center, { backgroundColor: c.bg }]}>
      <Text variant="title">{strings.db.errorTitle}</Text>
      <Text color="ink2" style={styles.note}>
        {strings.db.errorNote}
      </Text>
    </View>
  );
}

export default function RootLayout() {
  // shortcut: a font load error still shows the app (system fallback) instead of a blank screen
  const [loaded, error] = useFonts(fontAssets);
  const db = useDatabase();
  const fontsDone = loaded || !!error;
  const dbDone = db.ready || !!db.error;
  // on success LaunchIntro hides the splash; on a DB error it is ours to hide
  useEffect(() => {
    if (fontsDone && db.error) void SplashScreen.hideAsync();
  }, [fontsDone, db.error]);
  if (!fontsDone || !dbDone) return null;

  return (
    <GestureHandlerRootView style={styles.fill}>
      <ThemeProvider>{db.error ? <DbError /> : <Root />}</ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  note: { textAlign: 'center' },
});
