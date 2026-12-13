// What goes with the session on sign-out (architecture 128.3): form drafts and every cache of API data.

import { DRAFTS_DATABASE } from '../platform/drafts';

/** Form drafts (W4): IndexedDB, field values only, 7 days, keyed by Firebase UID (src/platform/drafts.ts). */
export { DRAFTS_DATABASE };

/** Deletes the drafts database. Resolves when deleted, missing, blocked by another tab, or without IndexedDB. */
export function clearDrafts(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve();
    const request = indexedDB.deleteDatabase(DRAFTS_DATABASE);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}

const cleanups = new Set<() => Promise<void>>();

/** Caches of API data (the query cache, W5) register their clear() here; it runs on every sign-out. */
export function registerSignOutCleanup(cleanup: () => Promise<void>): () => void {
  cleanups.add(cleanup);
  return () => cleanups.delete(cleanup);
}

export function signOutCleanups(): readonly (() => Promise<void>)[] {
  return [...cleanups];
}
