import { Headline } from '@/ui/Text';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

/** Skeleton for tabs whose features arrive in later milestones. */
export function PlaceholderScreen({ title, note }: { title: string; note: string }) {
  return (
    <Screen>
      <Headline>{title}</Headline>
      <EmptyState note={note} />
    </Screen>
  );
}
