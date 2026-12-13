// The page's one push controller (T329), shared by the "Notify me" controls and the foreground messages. Its
// clean-up deletes this browser's token on every sign-out (src/state/session-cleanup.ts).
import type { PublicConfig } from '../../lib/public-config';
import type { SessionStore } from '../../state/session-store';
import { registerSignOutCleanup } from '../../state/session-cleanup';
import type { PushPort } from './controller';
import { createPushController, registerDevice, type MarkerStore, type PushController, type PushMarker } from './controller';

// The marker lives in IndexedDB (never localStorage, ADR-037) and holds the Firebase UID and a SHA-256 of the token
// sent to the API: the token itself is kept only by the Firebase SDK.
const DATABASE = 'aqarati-push';
const STORE = 'marker';
const KEY = 'current';

/** One request on the marker store; any failure (no IndexedDB, blocked) answers null. */
function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DATABASE, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = open.onblocked = () => resolve(null);
      open.onsuccess = () => {
        const db = open.result;
        try {
          const request = run(db.transaction(STORE, mode).objectStore(STORE));
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => resolve(null);
        } catch {
          resolve(null);
        } finally {
          db.close();
        }
      };
    } catch {
      resolve(null);
    }
  });
}

const browserMarker: MarkerStore = {
  async read() {
    const value = (await withStore('readonly', (store) => store.get(KEY))) as Partial<PushMarker> | null;
    return value && typeof value.uid === 'string' && typeof value.token === 'string' ? { uid: value.uid, token: value.token } : null;
  },
  async write(marker) {
    await withStore('readwrite', (store) => store.put(marker, KEY));
  },
  async clear() {
    await withStore('readwrite', (store) => store.delete(KEY));
  },
};

async function sha256(token: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token) as Uint8Array<ArrayBuffer>));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

let controller: PushController | undefined;

export function pushControllerFor(config: PublicConfig, store: SessionStore, port: PushPort | null): PushController {
  // Server rendering: a controller of its own that never starts (effects run in the browser only).
  if (typeof window === 'undefined') return createPushController({ port: null, register: async () => {}, marker: { read: () => null, write: () => {}, clear: () => {} } });
  if (!controller) {
    const created = createPushController({
      port: config.firebase?.push ? port : null,
      register: (token) => (store.api ? registerDevice(store.api, token) : Promise.reject(new Error('no API'))),
      marker: browserMarker,
      digest: sha256,
    });
    registerSignOutCleanup(() => created.signOut());
    controller = created;
  }
  return controller;
}
