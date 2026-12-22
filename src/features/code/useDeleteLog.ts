import { useCallback, useState } from 'react';

import { attempt, done } from '@/features/fuel/attempt';
import { strings } from '@/strings';
import { type UndoState, undoState } from '@/ui/UndoBar';

import { logTitle } from './format';
import { type LogRow, setLogDeleted } from './repo';

/** Swipe-delete for a log with an Undo bar. */
export function useDeleteLog() {
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const onDelete = useCallback((l: LogRow) => {
    if (!done(() => setLogDeleted([l.id], true))) return;
    setUndo(
      undoState(strings.code.deleted(logTitle(l)), () =>
        attempt(() => setLogDeleted([l.id], false)),
      ),
    );
  }, []);
  return { undo, clearUndo, onDelete };
}
