'use client';

import { useCallback, useEffect, useRef } from 'react';
import { browserDrafts, DraftSaver, type DraftValues } from '../platform/drafts';
import { registerSignOutCleanup } from './session-cleanup';

/**
 * A form's draft (src/platform/drafts.ts): the saved values are offered once to restore, then every change is
 * saved 1 s after the last one. The form passes only fields it may keep; the store refuses denied names anyway.
 * Returns discard(), for when the form is sent (or, with keepSaving, cleared to start again: what is typed next is
 * saved as before). Without IndexedDB the form simply has no draft.
 */
export function useDraft(owner: string | null, formId: string | null, values: Record<string, unknown>, restore: (saved: DraftValues) => void) {
  const saver = useRef<DraftSaver | null>(null);
  const restored = useRef(false);
  const restoreRef = useRef(restore);

  useEffect(() => {
    restoreRef.current = restore;
  });

  useEffect(() => {
    const store = browserDrafts();
    if (!store || !owner || !formId) return;
    const current = new DraftSaver(store, registerSignOutCleanup, 1000);
    saver.current = current;
    restored.current = false;
    let live = true;
    void store.load(owner, formId).then((saved) => {
      if (!live) return;
      if (saved) {
        current.remember(owner, formId, saved);
        restoreRef.current(saved);
      }
      restored.current = true;
    });
    return () => {
      live = false;
      // Leaving the page keeps what was typed until now.
      void current.flush().finally(() => current.dispose());
      if (saver.current === current) saver.current = null;
    };
  }, [owner, formId]);

  useEffect(() => {
    if (!restored.current || !owner || !formId) return;
    saver.current?.schedule(owner, formId, values);
  }, [values, owner, formId]);

  return useCallback(async ({ keepSaving = false }: { keepSaving?: boolean } = {}) => {
    saver.current?.cancel();
    if (!keepSaving) restored.current = false;
    // A save already being written lands first, then the draft is removed.
    await saver.current?.idle();
    if (owner && formId) await browserDrafts()?.remove(owner, formId);
  }, [owner, formId]);
}
