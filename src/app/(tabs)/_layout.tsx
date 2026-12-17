import { router, usePathname } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { bento } from '@/theme/tokens';
import { TAB_BAR_GAP, TABS, TabBarView } from '@/ui/TabBar';

const HREF = { index: '/', train: '/train', fuel: '/fuel', code: '/code', plan: '/plan' } as const;

/** The navigator's own bar is hidden; our floating bento bar sits over the screens. */
export default function TabsLayout() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const current = usePathname().split('/')[1] || 'index';
  const active = Math.max(
    0,
    TABS.findIndex((t) => t.key === current),
  );

  return (
    <View style={styles.fill}>
      <Tabs
        tabBar={() => null}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
      >
        {TABS.map((t) => (
          <Tabs.Screen key={t.key} name={t.key} />
        ))}
      </Tabs>
      <View style={[styles.bar, { bottom: insets.bottom + TAB_BAR_GAP }]} pointerEvents="box-none">
        <TabBarView active={active} onSelect={(i) => router.navigate(HREF[TABS[i].key])} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { position: 'absolute', left: bento.side + 6, right: bento.side + 6 },
});
