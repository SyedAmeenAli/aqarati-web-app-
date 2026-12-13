// Web push opt-in (T329): the state machine (state.ts) driven by the browser / Firebase (PushPort), the API and a
// marker of this browser's registration. Nothing here prompts by itself: only optIn(), from the click.
import { call, newIdempotencyKey, type ApiClient } from '../../api/client';
import { initialPushState, nextPushState, type Permission, type PushEvent, type PushState } from './state';

/** The browser and Firebase Messaging (src/platform/push.ts). */
export interface PushPort {
  /** The browser has web push (service worker, Push API, notifications) and Firebase Messaging accepts it. */
  supported(): Promise<boolean>;
  permission(): Permission;
  /** The browser prompt. Called only from a click. */
  requestPermission(): Promise<Permission>;
  /** The FCM token of this browser (the SDK renews it when needed). */
  getToken(): Promise<string>;
  /** Deletes the token in this browser and at FCM: this browser receives nothing more. */
  deleteToken(): Promise<void>;
}

/** The user this browser is registered for and the token sent to the API, as given by digest (a SHA-256 in the
 * browser: the token itself is kept only by the Firebase SDK). */
export interface PushMarker {
  uid: string;
  token: string;
}

type MaybePromise<T> = T | Promise<T>;

export interface MarkerStore {
  read(): MaybePromise<PushMarker | null>;
  write(marker: PushMarker): MaybePromise<void>;
  clear(): MaybePromise<void>;
}

export interface PushController {
  state(): PushState;
  subscribe(listener: () => void): () => void;
  /** The session's user (null: signed out). Refreshes this browser's token when it opted in; never prompts. */
  start(uid: string | null): Promise<void>;
  /** The "Notify me" click. */
  optIn(): Promise<void>;
  /** Sign-out clean-up: deletes this browser's token. Never waits more than deleteTimeoutMs. */
  signOut(): Promise<void>;
}

/** POST /me/devices { fcm_token, platform: web }: one key per intent. */
export async function registerDevice(api: ApiClient, token: string): Promise<void> {
  await call(api.POST('/me/devices', { body: { fcm_token: token, platform: 'web' }, params: { header: { 'Idempotency-Key': newIdempotencyKey() } } }));
}

const settle = (promise: Promise<unknown>, ms: number) =>
  Promise.race([promise.catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms))]);

export function createPushController({
  port,
  register,
  marker,
  digest = async (token) => token,
  deleteTimeoutMs = 3000,
}: {
  port: PushPort | null;
  register: (token: string) => Promise<void>;
  marker: MarkerStore;
  /** What the marker keeps of a token. */
  digest?: (token: string) => Promise<string>;
  deleteTimeoutMs?: number;
}): PushController {
  let state: PushState = 'unavailable';
  let uid: string | null = null;
  let busy: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  const set = (next: PushState) => {
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  };
  const send = (event: PushEvent) => set(nextPushState(state, event));

  /** Deletes this browser's token (bounded), then the marker. */
  const drop = async () => {
    if (port) await settle(port.deleteToken(), deleteTimeoutMs);
    await marker.clear();
  };

  /** getToken, then POST only when it differs from the marker. */
  const registerToken = async (owner: string) => {
    try {
      const token = await port!.getToken();
      const kept = await digest(token);
      if ((await marker.read())?.token !== kept) {
        await register(token);
        await marker.write({ uid: owner, token: kept });
      }
      if (uid === owner) send({ type: 'registered' });
    } catch {
      if (uid === owner) send({ type: 'failed' });
    }
  };

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async start(user) {
      uid = user;
      const saved = await marker.read();
      // A registration of another user, or of a session that ended without signing out (a closed tab).
      if (saved && saved.uid !== user) await drop();
      if (!port || user === null) return set('unavailable');
      const supported = await port.supported().catch(() => false);
      const permission = supported ? port.permission() : 'default';
      const optedIn = (await marker.read())?.uid === user;
      if (optedIn && permission !== 'granted') await marker.clear();
      set(initialPushState({ configured: true, signedIn: true, supported, permission, optedIn: optedIn && permission === 'granted' }));
      if (state === 'granted') {
        // Refresh: the token may have changed since the last visit.
        state = 'registering';
        await registerToken(user);
        // A failed refresh keeps the control as it was: the last token is still registered.
        if ((state as PushState) === 'failed') set('granted');
      }
    },
    optIn() {
      return (busy ??= (async () => {
        if (!port || uid === null) return;
        const owner = uid;
        send({ type: 'click', permission: port.permission() });
        if (state === 'prompting') {
          const answer = await port.requestPermission().catch((): Permission => 'default');
          send({ type: 'answered', permission: answer });
        }
        if (state === 'registering') await registerToken(owner);
      })().finally(() => {
        busy = undefined;
      }));
    },
    async signOut() {
      uid = null;
      if (await marker.read()) await drop();
      set('unavailable');
    },
  };
}
