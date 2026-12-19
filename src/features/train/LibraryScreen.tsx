import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'phosphor-react-native';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EQUIPMENT,
  type Equipment,
  filterExercises,
  type Muscle,
  MUSCLES,
} from '@/domain/exercises';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { Row, Separator } from '@/ui/HairlineList';

import {
  addTemplateExercise,
  addWorkoutExercise,
  type ExerciseRow,
  replaceWorkoutExercise,
  useExercises,
} from './repo';

type Mode = 'browse' | 'add' | 'replace' | 'template';

function Filters<T extends string>({
  all,
  options,
  value,
  labels,
  onChange,
}: {
  all: string;
  options: readonly T[];
  value: T | null;
  labels: Record<string, string | undefined>;
  onChange: (v: T | null) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
    >
      <Chip role="radio" label={all} selected={value === null} onPress={() => onChange(null)} />
      {options.map((o) => (
        <Chip
          key={o}
          role="radio"
          label={labels[o] ?? o}
          selected={value === o}
          onPress={() => onChange(value === o ? null : o)}
        />
      ))}
    </ScrollView>
  );
}

/**
 * The exercise library: search, filter by muscle and equipment. Opened to browse (tap = edit), or
 * to pick one for a workout (add / replace) or a split day (template).
 */
export function LibraryScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; id?: string }>();
  const mode: Mode =
    (['add', 'replace', 'template'] as const).find((m) => m === params.mode) ?? 'browse';
  const { settings } = useSettings();
  const { list, loaded } = useExercises();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const shown = useMemo(
    () => filterExercises(list, query, muscle, equipment),
    [list, query, muscle, equipment],
  );
  const prefs = { overload: settings.overload };

  function pick(e: ExerciseRow) {
    const id = params.id;
    if (mode === 'browse' || !id)
      return router.push({ pathname: '/train/exercise', params: { id: e.id } });
    const ok = attempt(() =>
      mode === 'add'
        ? addWorkoutExercise(id, e.id, prefs)
        : mode === 'replace'
          ? replaceWorkoutExercise(id, e.id, prefs)
          : addTemplateExercise(id, e.id),
    );
    if (ok) router.back();
  }

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={shown}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        renderItem={({ item }) => (
          <Row
            title={item.name}
            subtitle={[
              strings.muscles[item.primaryMuscle],
              item.equipment ? strings.equipment[item.equipment] : null,
              item.isCustom ? strings.library.custom : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => pick(item)}
            trailing={
              mode === 'browse' ? undefined : <Plus size={20} weight="bold" color={c.ink} />
            }
          />
        )}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader
              title={mode === 'browse' ? strings.library.title : strings.library.pickTitle}
            />
            <Field
              label={strings.library.search}
              placeholder={strings.library.searchPlaceholder}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
            <Filters
              all={strings.library.allMuscles}
              options={MUSCLES}
              value={muscle}
              labels={strings.muscles}
              onChange={setMuscle}
            />
            <Filters
              all={strings.library.anyEquipment}
              options={EQUIPMENT}
              value={equipment}
              labels={strings.equipment}
              onChange={setEquipment}
            />
            <Button
              label={strings.library.newExercise}
              tone="tile"
              onTone="ink"
              onPress={() => router.push('/train/exercise')}
            />
          </View>
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              note={strings.library.empty}
              onPress={() => router.push({ pathname: '/train/exercise', params: { name: query } })}
            />
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: space.sm, marginBottom: space.sm },
  chips: { gap: space.xs },
});
