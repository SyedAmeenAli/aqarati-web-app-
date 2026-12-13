'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { IdleSignOut } from '../components/session/IdleSignOut';
import type { PushController } from '../features/push/controller';
import { pushControllerFor } from '../features/push/page';
import { PushMessages } from '../features/push/PushMessages';
import type { IdleSettings } from '../lib/idle-config';
import type { Locale } from '../lib/locale';
import type { Messages } from '../lib/messages';
import type { PublicConfig } from '../lib/public-config';
import type { AccountPort, SecurityPort } from '../platform/auth';
import { browserDrafts, GUEST } from '../platform/drafts';
import { firebaseAuthPort } from '../platform/firebase';
import type { SessionState } from './guards';
import { pageQueryClient } from './query';
import { clearDrafts, signOutCleanups } from './session-cleanup';
import { SessionStore } from './session-store';

interface SessionContextValue {
  store: SessionStore;
  /** Sign-up and password reset; null when sign-in is not configured on this server. */
  account: AccountPort | null;
  /** Re-authentication and "keep me signed in"; null when sign-in is not configured on this server. */
  security: SecurityPort | null;
  config: PublicConfig;
  locale: Locale;
  /** The page language's texts, passed by the server: no text file is part of the browser JavaScript. */
  texts: Messages;
  /** Web push opt-in of this browser (T329); its state is unavailable on a server without push. */
  push: PushController;
}

const SessionContext = createContext<SessionContextValue | null>(null);

// One Firebase app and one store per page load, shared by every session layout (sign-in, account, workspace).
let authPort: ReturnType<typeof firebaseAuthPort> | undefined;
const stores = new Map<Locale, SessionStore>();

/** The page's Firebase port: sign-in, sign-up, re-authentication (null when sign-in is not configured). */
export function portFor(config: PublicConfig) {
  return config.firebase && config.apiBaseUrl ? (authPort ??= firebaseAuthPort(config.firebase)) : null;
}

/** The page's one session store for this language (shared with the account menu of the public pages). */
export function storeFor(config: PublicConfig, locale: Locale): SessionStore {
  let store = stores.get(locale);
  if (!store) {
    const auth = portFor(config);
    store = new SessionStore({
      auth,
      social: auth,
      account: auth,
      baseUrl: config.apiBaseUrl,
      locale,
      buildId: config.buildId,
      cleanups: signOutCleanups,
      clearDrafts,
      clearGuestDrafts: async () => browserDrafts()?.removeOwner(GUEST),
    });
    stores.set(locale, store);
  }
  return store;
}

const LOADING: SessionState = { status: 'loading' };

/**
 * The signed-in session of the session pages, from the Firebase SDK and GET /me, with the page's query cache (in
 * memory only, emptied on sign-out) and idle sign-out.
 */
export function SessionProvider({ config, idle, locale, texts, children }: { config: PublicConfig; idle: IdleSettings; locale: Locale; texts: Messages; children: ReactNode }) {
  const store = storeFor(config, locale);
  const port = portFor(config);
  const push = pushControllerFor(config, store, port?.push ?? null);
  useEffect(() => store.start(), [store]);
  useEffect(() => {
    // Web push follows the session: refreshed for the signed-in user, nothing for anyone else (never a prompt).
    let current: string | null | undefined;
    const follow = () => {
      const state = store.getState();
      if (state.status === 'loading' || state.status === 'error') return;
      const uid = state.status === 'signedIn' ? store.uid() : null;
      if (uid === current) return;
      current = uid;
      void push.start(uid);
    };
    follow();
    return store.subscribe(follow);
  }, [store, push]);
  useEffect(() => {
    // Nothing of a session outlives it: after any sign-out, and when another user signs in, the cache is emptied
    // again (a page that rendered during the sign-out may have asked once more).
    let owner: string | null = null;
    return store.subscribe(() => {
      const state = store.getState();
      const uid = state.status === 'signedIn' ? store.uid() : null;
      if (state.status === 'loading') return;
      if (uid === null || (owner !== null && uid !== owner)) {
        const client = pageQueryClient();
        void client.cancelQueries().then(() => client.clear());
      }
      owner = uid;
    });
  }, [store]);
  return (
    <SessionContext.Provider value={{ store, account: port, security: port, config, locale, texts, push }}>
      <QueryClientProvider client={pageQueryClient()}>
        {children}
        <IdleSignOut store={store} security={port} settings={idle} texts={texts.idle} />
        <PushMessages />
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession needs a SessionProvider');
  const state = useSyncExternalStore(context.store.subscribe, context.store.getState, () => LOADING);
  const upgradeRequired = useSyncExternalStore(context.store.subscribe, context.store.upgradeRequired, () => false);
  const verificationRequired = useSyncExternalStore(context.store.subscribe, context.store.verificationRequired, () => false);
  return { ...context, state, upgradeRequired, verificationRequired };
}
