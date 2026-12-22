import { router } from 'expo-router';
import { Trash } from 'phosphor-react-native';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { attempt, done } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { sessionSubtitle, sessionTitle } from './format';
import { type SessionRow, setSessionDeleted, useFocusSessions } from './repo';

const f = strings.focus;

/** Every saved focus session, newest first (virtualised), with a delete that can be undone. */
export function FocusLogScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { sessions, loaded } = useFocusSessions();
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  function remove(s: SessionRow) {
    if (!done(() => setSessionDeleted(s.id, true))) return;
    setUndo(undoState(f.removed, () => attempt(() => setSessionDeleted(s.id, false))));
  }

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        initialNumToRender={20}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={<BackHeader title={f.logTitle} />}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <View style={styles.fill}>
              <Row title={sessionTitle(item)} subtitle={sessionSubtitle(item, today)} />
            </View>
            {/* sessions have no edit screen, so delete is a visible button, not only a swipe */}
            <PressableScale
              haptic
              accessibilityLabel={f.remove(
                `${sessionTitle(item)}, ${sessionSubtitle(item, today)}`,
              )}
              onPress={() => remove(item)}
              style={styles.remove}
            >
              <Trash size={20} weight="bold" color={c.ink2} />
            </PressableScale>
          </View>
        )}
        ListEmptyComponent={
          loaded ? <EmptyState note={f.logEmpty} onPress={() => router.back()} /> : undefined
        }
      />
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  item: { flexDirection: 'row', alignItems: 'center' },
  remove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
