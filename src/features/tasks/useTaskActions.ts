import { useCallback, useState } from 'react';

import { attempt, done } from '@/features/fuel/attempt';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { type UndoState, undoState } from '@/ui/UndoBar';

import { setTaskDone, setTasksDeleted, type TaskRow } from './repo';

/** Ticks a task, or unticks a finished one. True when it went through. */
export function toggleTask(task: TaskRow): boolean {
  const finish = task.completedAt === null;
  const ok = done(() => setTaskDone(task.id, finish));
  if (ok && finish) haptics.success();
  return ok;
}

/** Tick and swipe-delete with an Undo bar, for lists the task then leaves. */
export function useTaskActions() {
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  function onTick(task: TaskRow) {
    if (!toggleTask(task)) return;
    const { completedAt } = task;
    const message = completedAt === null ? strings.tasks.finished : strings.tasks.reopened;
    setUndo(
      undoState(message(task.title), () =>
        attempt(() => setTaskDone(task.id, completedAt !== null, completedAt ?? undefined)),
      ),
    );
  }

  function onDelete(task: TaskRow) {
    if (!done(() => setTasksDeleted([task.id], true))) return;
    setUndo(
      undoState(strings.tasks.deleted(task.title), () =>
        attempt(() => setTasksDeleted([task.id], false)),
      ),
    );
  }

  return { undo, clearUndo, onTick, onDelete };
}
