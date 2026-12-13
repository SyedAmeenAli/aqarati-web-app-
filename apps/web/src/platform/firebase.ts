// The Firebase JS SDK in the browser, loaded only when a session page opens. The customer tenant only (staff in
// the admin tenant cannot sign in here). Persistence: the tab's session storage by default, IndexedDB with "keep
// me signed in": never localStorage and never a cookie (ADR-037). The SDK keeps the tokens; nothing here stores them.
import type { FirebaseWebConfig } from '../lib/public-config';
import type { PushPort } from '../features/push/controller';
import { AuthFailure, authFailureReason, socialResultKind, type AccountPort, type AuthPort, type SecurityPort, type SocialPort, type SocialProvider, type SocialResult } from './auth';
import { browserPushPort } from './push';

async function load(config: FirebaseWebConfig) {
  const [{ initializeApp }, authSdk] = await Promise.all([import('@firebase/app'), import('@firebase/auth')]);
  const app = initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    // One app ID for App Check and web push (FIREBASE_APP_ID); Messaging also needs the sender ID.
    ...(config.appCheck || config.push ? { appId: (config.appCheck ?? config.push)!.appId } : {}),
    ...(config.push ? { messagingSenderId: config.push.messagingSenderId } : {}),
  });
  // Session persistence first: with no saved user, that is where a new sign-in goes. A user saved in IndexedDB
  // ("keep me signed in") stays there, and one saved in the tab stays in the tab (the SDK never moves either).
  const auth = authSdk.initializeAuth(app, {
    persistence: [authSdk.browserSessionPersistence, authSdk.indexedDBLocalPersistence],
  });
  auth.tenantId = config.tenantId;
  // A demo build: this site answers the Firebase endpoints itself (src/demo); no Google service is contacted.
  if (config.emulatorUrl) authSdk.connectAuthEmulator(auth, config.emulatorUrl, { disableWarnings: true });

  let appCheckToken = async (): Promise<string | null> => null;
  if (config.appCheck) {
    try {
      const appCheckSdk = await import('@firebase/app-check');
      const appCheck = appCheckSdk.initializeAppCheck(app, {
        provider: new appCheckSdk.ReCaptchaEnterpriseProvider(config.appCheck.siteKey),
        isTokenAutoRefreshEnabled: true,
      });
      // A failed App Check token never blocks a call: the API decides (APP_CHECK_REQUIRED).
      appCheckToken = () => appCheckSdk.getToken(appCheck).then((result) => result.token, () => null);
    } catch {
      // App Check could not start (for example reCAPTCHA blocked): calls go without it.
    }
  }
  return { app, auth, authSdk, appCheckToken };
}

/**
 * Whether the SDK's IndexedDB store holds a record with this key (a count: the record is never read). No answer
 * within 2 s counts as no: idle sign-out then applies.
 */
function persistedInIndexedDb(key: string): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 2000);
    const done = (value: boolean) => {
      clearTimeout(timer);
      resolve(value);
    };
    try {
      const open = indexedDB.open('firebaseLocalStorageDb');
      // No such database: opening would create it, so the open is aborted.
      open.onupgradeneeded = () => open.transaction?.abort();
      open.onerror = open.onblocked = () => done(false);
      open.onsuccess = () => {
        const db = open.result;
        try {
          const count = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').count(key);
          count.onsuccess = () => done(count.result > 0);
          count.onerror = () => done(false);
        } catch {
          done(false);
        } finally {
          db.close();
        }
      };
    } catch {
      done(false);
    }
  });
}

/** The provider a redirect sign-in left for, kept in this tab until the page is back (sessionStorage, no personal data). */
const REDIRECT_KEY = 'aqarati.socialRedirect';
const PROVIDER_ID: Record<SocialProvider, string> = { google: 'google.com', apple: 'apple.com' };

function storedRedirect(): SocialProvider | null {
  try {
    const value = sessionStorage.getItem(REDIRECT_KEY);
    return value === 'google' || value === 'apple' ? value : null;
  } catch {
    return null;
  }
}

const failure = (error: unknown) =>
  new AuthFailure(authFailureReason(typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''));

/** The AuthPort over the Firebase SDK. The SDK is loaded on first use; every call waits for it. */
export function firebaseAuthPort(config: FirebaseWebConfig): AuthPort & AccountPort & SecurityPort & SocialPort & { push: PushPort | null } {
  let loading: ReturnType<typeof load> | undefined;
  const sdk = () => (loading ??= load(config));
  /** Runs a call on the SDK; its error becomes an AuthFailure. */
  const run = async (action: (loaded: Awaited<ReturnType<typeof load>>) => Promise<unknown>) => {
    const loaded = await sdk();
    try {
      await action(loaded);
    } catch (error) {
      throw failure(error);
    }
  };

  type Sdk = Awaited<ReturnType<typeof load>>;
  type Credential = NonNullable<ReturnType<Sdk['authSdk']['GoogleAuthProvider']['credentialFromError']>>;
  // A Google or Apple credential whose email has a password account: linked after the password sign-in (memory only).
  let pending: Credential | null = null;

  // initializeAuth sets no popup/redirect resolver (it would load Google's iframe on every page), so each popup and
  // redirect call passes the browser one: without it Firebase refuses the call (auth/argument-error).
  const provider =({ authSdk }: Sdk, name: SocialProvider) => {
    if (name === 'google') return new authSdk.GoogleAuthProvider();
    const apple = new authSdk.OAuthProvider('apple.com');
    apple.addScope('email');
    apple.addScope('name');
    return apple;
  };
  // The local end-to-end server's stand-in for the provider: the test credential its config sends (providerStub).
  const stubCredential = ({ authSdk }: Sdk, name: SocialProvider, idToken: string) =>
    name === 'google' ? authSdk.GoogleAuthProvider.credential(idToken) : new authSdk.OAuthProvider(PROVIDER_ID[name]).credential({ idToken, rawNonce: 'e2e' });
  const stub = config.providerStub;

  const signedIn = ({ authSdk }: Sdk, result: Awaited<ReturnType<Sdk['authSdk']['signInWithPopup']>>): SocialResult => {
    const profile = (authSdk.getAdditionalUserInfo(result)?.profile ?? {}) as Record<string, unknown>;
    const [first = '', ...rest] = (result.user.displayName ?? '').trim().split(/\s+/);
    const text = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim() ? value.trim() : fallback);
    return { kind: 'signedIn', firstName: text(profile.given_name, first), lastName: text(profile.family_name, rest.join(' ')) };
  };
  const refused = ({ authSdk }: Sdk, name: SocialProvider, error: unknown): SocialResult => {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
    if (code !== 'auth/account-exists-with-different-credential') return { kind: socialResultKind(code) };
    pending = (name === 'google' ? authSdk.GoogleAuthProvider : authSdk.OAuthProvider).credentialFromError(error as never);
    const email = (error as { customData?: { email?: unknown } }).customData?.email;
    return { kind: 'accountExists', email: typeof email === 'string' ? email : null };
  };

  return {
    async signInWith(name, mode) {
      const loaded = await sdk();
      const { auth, authSdk } = loaded;
      pending = null;
      try {
        await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
        if (mode === 'redirect') {
          sessionStorage.setItem(REDIRECT_KEY, name);
          // Back on this same URL; resumeSocial reads the result.
          if (stub) window.location.assign(window.location.href);
          else await authSdk.signInWithRedirect(auth, provider(loaded, name), authSdk.browserPopupRedirectResolver);
          return { kind: 'redirecting' };
        }
        const result = stub ? await authSdk.signInWithCredential(auth, stubCredential(loaded, name, stub[name])) : await authSdk.signInWithPopup(auth, provider(loaded, name), authSdk.browserPopupRedirectResolver);
        return signedIn(loaded, result);
      } catch (error) {
        return refused(loaded, name, error);
      }
    },
    redirectPending: () => storedRedirect() !== null,
    async redirectResult() {
      const name = storedRedirect();
      if (!name) return null;
      try {
        sessionStorage.removeItem(REDIRECT_KEY);
      } catch {
        // Storage off: the result is still read once below.
      }
      const loaded = await sdk();
      try {
        const result = stub ? await loaded.authSdk.signInWithCredential(loaded.auth, stubCredential(loaded, name, stub[name])) : await loaded.authSdk.getRedirectResult(loaded.auth, loaded.authSdk.browserPopupRedirectResolver);
        return result ? { ...signedIn(loaded, result), provider: name } : null;
      } catch (error) {
        return { ...refused(loaded, name, error), provider: name };
      }
    },
    async linkPending() {
      const { auth, authSdk } = await sdk();
      const credential = pending;
      pending = null;
      if (!credential || !auth.currentUser) return false;
      try {
        await authSdk.linkWithCredential(auth.currentUser, credential);
        return true;
      } catch {
        return false;
      }
    },
    forgetPending() {
      pending = null;
    },
    // Web push (T329) on the same Firebase app; null on a server without push.
    push: config.push ? browserPushPort(config.push.vapidKey, async () => (await sdk()).app) : null,
    onUserChanged(listener) {
      let unsubscribe: (() => void) | undefined;
      let stopped = false;
      void sdk().then(({ auth, authSdk }) => {
        if (!stopped) unsubscribe = authSdk.onAuthStateChanged(auth, (user) => listener(user?.uid ?? null));
      });
      return () => {
        stopped = true;
        unsubscribe?.();
      };
    },
    async signIn(email, password, keepSignedIn) {
      const { auth, authSdk } = await sdk();
      try {
        await authSdk.setPersistence(auth, keepSignedIn ? authSdk.indexedDBLocalPersistence : authSdk.browserSessionPersistence);
        await authSdk.signInWithEmailAndPassword(auth, email, password);
      } catch (error) {
        throw failure(error);
      }
    },
    async signOut() {
      const { auth, authSdk } = await sdk();
      await authSdk.signOut(auth);
    },
    async idToken(forceRefresh) {
      const { auth } = await sdk();
      const user = auth.currentUser;
      if (!user) return null;
      try {
        return await user.getIdToken(forceRefresh);
      } catch (error) {
        throw failure(error);
      }
    },
    async appCheckToken() {
      return (await sdk()).appCheckToken();
    },
    createAccount: (email, password) =>
      run(async ({ auth, authSdk }) => {
        await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
        await authSdk.createUserWithEmailAndPassword(auth, email, password);
      }),
    // Emails Firebase sends use the page's language, read per call (the language can change without a reload).
    sendEmailVerification: (languageCode) =>
      run(({ auth, authSdk }) => {
        auth.languageCode = languageCode;
        return auth.currentUser ? authSdk.sendEmailVerification(auth.currentUser) : Promise.resolve();
      }),
    deleteCurrentUser: () => run(({ auth, authSdk }) => (auth.currentUser ? authSdk.deleteUser(auth.currentUser) : Promise.resolve())),
    // Fails closed: true only when the user record is found in the SDK's IndexedDB store and not in the tab's
    // sessionStorage. Only the presence of the record's key is checked, never its value. Anything unknown (blocked
    // storage, another SDK layout) counts as a tab-only session, so idle sign-out applies.
    async keepSignedIn() {
      const key = `firebase:authUser:${config.apiKey}:[DEFAULT]`;
      try {
        for (let i = 0; i < sessionStorage.length; i++) if (sessionStorage.key(i) === key) return false;
      } catch {
        return false;
      }
      return persistedInIndexedDb(key);
    },
    async reauthenticate(password) {
      const { auth, authSdk } = await sdk();
      const user = auth.currentUser;
      if (!user?.email) throw new AuthFailure('sessionExpired');
      try {
        await authSdk.reauthenticateWithCredential(user, authSdk.EmailAuthProvider.credential(user.email, password));
      } catch (error) {
        throw failure(error);
      }
    },
    sendPasswordReset: (email, languageCode) =>
      run(({ auth, authSdk }) => {
        auth.languageCode = languageCode;
        return authSdk.sendPasswordResetEmail(auth, email);
      }),
  };
}
