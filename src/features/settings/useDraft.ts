import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Text being typed over a saved setting. `commit` saves it (use it for onEndEditing); leaving the
 * screen commits too, because Back can close it before the field reports the end of editing.
 */
export function useDraft(save: (text: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<string | null>(null);
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });

  const change = useCallback((text: string) => {
    pending.current = text;
    setDraft(text);
  }, []);
  const commit = useCallback(() => {
    const text = pending.current;
    pending.current = null;
    setDraft(null);
    if (text !== null) latest.current(text);
  }, []);
  // its cleanup runs on blur and on unmount
  useFocusEffect(useCallback(() => commit, [commit]));

  return { draft, change, commit };
}
