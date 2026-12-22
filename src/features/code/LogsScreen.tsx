import { router } from 'expo-router';
import { Trash } from 'phosphor-react-native';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { UndoBar } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { logSubtitle, logTitle } from './format';
import { useLogs } from './repo';
import { useDeleteLog } from './useDeleteLog';

/** Every log, newest first (virtualised: 1000+ logs stay smooth). Tap to edit, swipe to delete. */
export function LogsScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { logs, loaded } = useLogs();
  const { undo, clearUndo, onDelete } = useDeleteLog();

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={logs}
        keyExtractor={(l) => l.id}
        initialNumToRender={20}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={<BackHeader title={strings.logs.title} />}
        renderItem={({ item }) => (
          <Row
            title={logTitle(item)}
            subtitle={logSubtitle(item, today)}
            onPress={() => router.push({ pathname: '/code/log', params: { id: item.id } })}
            actions={[{ icon: Trash, label: strings.code.delete, onPress: () => onDelete(item) }]}
          />
        )}
        ListEmptyComponent={
          loaded ? (
            <EmptyState note={strings.logs.empty} onPress={() => router.push('/code/log')} />
          ) : undefined
        }
      />
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
});
