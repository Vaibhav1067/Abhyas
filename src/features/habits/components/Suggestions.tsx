import { habitSuggestions } from '@/db/seed/habits';
import { done } from '@/features/fuel/attempt';
import { Section } from '@/features/settings/components/Section';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { Chip, ChipRow } from '@/ui/Choice';

import { type HabitRow, saveHabit } from '../repo';

const norm = (name: string) => name.trim().toLowerCase();

/** One-tap habits to start with. Ones already there (archived too) are left out. */
export function Suggestions({ habits }: { habits: HabitRow[] }) {
  const taken = new Set(habits.map((h) => norm(h.name)));
  const left = habitSuggestions.filter((x) => !taken.has(norm(x.name)));
  if (!left.length) return null;
  return (
    <Section label={strings.habits.suggestions}>
      <ChipRow>
        {left.map((x) => (
          <Chip
            key={x.name}
            role="button"
            label={`+ ${x.name}`}
            accessibilityLabel={strings.habits.addNamed(x.name)}
            selected={false}
            onPress={() => {
              const added = done(() =>
                saveHabit({
                  ...x,
                  tone: 'habit',
                  schedule: { kind: 'daily' },
                  reminderTime: null,
                  isHabitOfWeek: false,
                }),
              );
              if (added) haptics.selection();
            }}
          />
        ))}
      </ChipRow>
    </Section>
  );
}
