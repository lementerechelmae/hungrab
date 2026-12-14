import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';

const DRAFT_PREFIX = 'hg_draft:';

/**
 * Persists form/input draft state in sessionStorage so opening/switching browser
 * tabs or reloading never discards recent inputs. Explicitly cleared on logout
 * or form completion.
 */
export function useSessionDraft<T>(
  key: string,
  initialValue: T
): [T, Dispatch<SetStateAction<T>>, () => void] {
  const storageKey = `${DRAFT_PREFIX}${key}`;

  const [state, setState] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw !== null) {
        return JSON.parse(raw) as T;
      }
    } catch {
      // Ignore storage read error
    }
    return initialValue;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Ignore quota / privacy storage error
    }
  }, [state, storageKey]);

  const clearDraft = useCallback(() => {
    setState(initialValue);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore storage removal error
    }
  }, [initialValue, storageKey]);

  return [state, setState, clearDraft];
}

/**
 * Wipes all saved HunGrab input drafts (invoked on explicit logout or account deletion).
 */
export function clearAllSessionDrafts(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(DRAFT_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage error
  }
}
