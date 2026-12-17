import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { LogBox, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useDatabase } from '@/db/client';
import { strings } from '@/strings';
import { fontAssets } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui/Text';

SplashScreen.preventAutoHideAsync();
// @gorhom/bottom-sheet 5.2 passes web-only dependency arrays to Reanimated hooks; harmless on native
LogBox.ignoreLogs(['[Reanimated] Dependencies should only be used on the web']);

function Root() {
  const { c } = useTheme();
  return (
    <BottomSheetModalProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
    </BottomSheetModalProvider>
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
  useEffect(() => {
    if (fontsDone && dbDone) SplashScreen.hideAsync();
  }, [fontsDone, dbDone]);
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
