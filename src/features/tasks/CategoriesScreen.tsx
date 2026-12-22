import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  CATEGORY_TONES,
  type CategoryInput,
  categoryProblem,
  MAX_CATEGORY_NAME,
} from '@/domain/tasks';
import { attempt, done } from '@/features/fuel/attempt';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { HairlineList, Row } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import { ToneDot } from './components/TaskLine';
import { toneOf } from './format';
import { type CategoryRow, saveCategory, setCategoryArchived, useCategories } from './repo';

const s = strings.tasks;

/** Colour choice. Each has its name: in Night several tones share one grey or red. */
function TonePicker({
  value,
  onChange,
}: {
  value: CategoryInput['tone'];
  onChange: (tone: CategoryInput['tone']) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.tones} accessibilityRole="radiogroup" accessibilityLabel={s.tone}>
      {CATEGORY_TONES.map((tone) => {
        const selected = tone === value;
        return (
          <PressableScale
            key={tone}
            haptic
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={s.tones[tone]}
            onPress={() => onChange(tone)}
            style={[styles.tone, { backgroundColor: selected ? c.ink : c.tile }]}
          >
            <View style={[styles.swatch, { backgroundColor: c[tone], borderColor: c.ink2 }]} />
            <Text variant="caption" color={selected ? 'bg' : 'ink'}>
              {s.tones[tone]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

function CategoryForm({
  existing,
  others,
  onDone,
}: {
  existing?: CategoryRow;
  others: CategoryRow[];
  onDone: () => void;
}) {
  const [v, setV] = useState<CategoryInput>({
    name: existing?.name ?? '',
    tone: toneOf(existing ?? null) ?? 'dsa',
  });
  const problem = categoryProblem(v, others);

  function save(restore: boolean) {
    const id = attempt(() => saveCategory(v, existing?.id));
    if (id && (!restore || done(() => setCategoryArchived(id, false)))) onDone();
  }

  return (
    <View style={styles.form}>
      <Field
        label={s.categoryName}
        value={v.name}
        maxLength={MAX_CATEGORY_NAME}
        onChangeText={(name) => setV({ ...v, name })}
        input={BottomSheetTextInput}
        error={v.name && problem ? s.categoryProblems[problem] : undefined}
      />
      <TonePicker value={v.tone} onChange={(tone) => setV({ ...v, tone })} />
      <Button
        // restoring goes through the same check, so two active categories never share a name
        label={existing?.archived ? s.restore : strings.common.save}
        disabled={!!problem}
        onPress={() => save(!!existing?.archived)}
      />
      {existing && !existing.archived ? (
        <Button
          label={s.archive}
          tone="tile"
          onTone="ink"
          onPress={() => done(() => setCategoryArchived(existing.id, true)) && onDone()}
        />
      ) : null}
    </View>
  );
}

/** Task categories: add, rename, recolour, archive and restore. Archived ones keep their tasks. */
export function CategoriesScreen() {
  const { categories, loaded } = useCategories();
  const sheet = useRef<SheetRef>(null);
  const seq = useRef(0);
  const [editing, setEditing] = useState<{ item?: CategoryRow; key: number } | null>(null);
  const active = categories.filter((c) => !c.archived);
  const archived = categories.filter((c) => c.archived);

  function open(item?: CategoryRow) {
    seq.current += 1; // a fresh form every time
    setEditing({ item, key: seq.current });
    sheet.current?.present();
  }

  const row = (c: CategoryRow) => (
    <Row key={c.id} title={c.name} leading={<ToneDot tone={toneOf(c)} />} onPress={() => open(c)} />
  );

  return (
    <Screen>
      <BackHeader title={s.categoriesTitle} />
      {loaded && !active.length ? (
        <EmptyState note={s.noCategories} onPress={() => open()} />
      ) : (
        <HairlineList>{active.map(row)}</HairlineList>
      )}
      <Button label={s.addCategory} tone="sessionTile" onTone="onSession" onPress={() => open()} />
      {archived.length ? (
        <Section label={s.archived} note={s.archivedNote}>
          <HairlineList>{archived.map(row)}</HairlineList>
        </Section>
      ) : null}
      <Sheet ref={sheet} title={editing?.item ? s.editCategory : s.newCategory}>
        {editing ? (
          <CategoryForm
            key={editing.key}
            existing={editing.item}
            others={active.filter((c) => c.id !== editing.item?.id)}
            onDone={() => sheet.current?.dismiss()}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  tones: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  tone: {
    minHeight: 48,
    paddingHorizontal: space.sm,
    borderRadius: 16,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1 },
});
