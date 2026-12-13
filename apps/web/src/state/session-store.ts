import { call, createApiClient, createApiFetch, type ApiClient, type SessionEnd, type SessionHooks } from '../api/client';
import { ApiError } from '../api/errors';
import type { Locale } from '../lib/locale';
import { AuthFailure, type AccountPort, type AuthPort, type SocialMode, type SocialPort, type SocialProvider, type SocialResult } from '../platform/auth';
import type { SessionState, SignOutReason } from './guards';

/** suspended and signedOut: the API ended the session right after sign-in; the page shows the session's state. */
export type SignInError =
  | 'invalidCredentials'
  | 'tooManyRequests'
  | 'network'
  | 'generic'
  | 'unavailable'
  | 'suspended'
  | 'signedOut';
export type SignInResult = { ok: true } | { ok: false; error: SignInError };

/** Where a Google or Apple sign-in leads (as the mobile app's T342). */
export type SocialOutcome = 'home' | 'otp' | 'locked' | 'signup' | 'link' | 'redirecting' | 'cancelled' | 'network' | 'unavailable' | 'failed' | 'busy';
/** A new person signed in with Google or Apple and has no account yet: the short end-user sign-up shows these names. */
export interface SocialSignup {
  provider: SocialProvider;
  firstName: string;
  lastName: string;
}

export interface SessionStoreOptions {
  /** null: sign-in is not configured on this server. */
  auth: AuthPort | null;
  /** Google and Apple sign-in; null or absent when sign-in is not configured. */
  social?: SocialPort | null;
  /** Removes a half-made Google or Apple user whose short sign-up was left. */
  account?: Pick<AccountPort, 'deleteCurrentUser'> | null;
  /** The API base URL; null when not configured. */
  baseUrl: string | null;
  locale: Locale;
  buildId: string;
  fetch?: (request: Request) => Promise<Response>;
  /** Run on every sign-out: caches of API data register here (W5 adds the query cache). */
  cleanups?: () => readonly (() => Promise<void>)[];
  /** Deletes the form drafts (IndexedDB) of the session. */
  clearDrafts?: () => Promise<void>;
  /** Deletes the drafts typed before sign-in (sign-up forms): run when a user signs in or signs up. */
  clearGuestDrafts?: () => Promise<void>;
  retryDelaysMs?: readonly number[];
}

const SIGN_IN_ERRORS: Record<AuthFailure['reason'], SignInError> = {
  invalidCredentials: 'invalidCredentials',
  // Firebase answers USER_DISABLED (a suspended account) even to a wrong password: a distinct message would reveal
  // that the account exists.
  accountUnavailable: 'invalidCredentials',
  tooManyRequests: 'tooManyRequests',
  network: 'network',
  sessionExpired: 'generic',
  unknown: 'generic',
};

/**
 * The browser session (architecture 125): restored by the Firebase SDK, read from GET /me, ended by sign-out or by
 * the API. Holds no token: the API wrapper asks the SDK for one on every call.
 */
export class SessionStore {
  readonly api: ApiClient | null;
  /** Public routes (for example GET /app/config): App Check when it is on, never the ID token. */
  readonly publicApi: ApiClient | null;
  /**
   * Sign-up and invitation acceptance: the new Firebase user's ID token, before the account exists. Its answers
   * never end the session (a 401 there is the sign-up's own error, shown on the form).
   */
  readonly registrationApi: ApiClient | null;
  private state: SessionState;
  private registering = false;
  private upgrade = false;
  private verification = false;
  private socialBusy = false;
  private signup: SocialSignup | null = null;
  private link: { provider: SocialProvider; email: string | null } | null = null;
  private currentUid: string | null = null;
  /** The signed-in user's hooks of the API wrapper; null when sign-in is not configured. */
  private readonly hooks: SessionHooks | null;
  private readonly listeners = new Set<() => void>();
  private started = false;
  private loading: Promise<void> | undefined;
  private ending: Promise<void> | undefined;

  constructor(private readonly options: SessionStoreOptions) {
    const { auth, baseUrl, locale, buildId, fetch, retryDelaysMs } = options;
    this.state = auth && baseUrl ? { status: 'loading' } : { status: 'unavailable' };
    this.hooks =
      auth && baseUrl
        ? {
            idToken: () => auth.idToken(false),
            refreshIdToken: async () => {
              try {
                return await auth.idToken(true);
              } catch (error) {
                // Firebase refuses: the user is disabled or the refresh token was revoked or expired.
                if (error instanceof AuthFailure && (error.reason === 'accountUnavailable' || error.reason === 'sessionExpired')) return null;
                throw error;
              }
            },
            appCheckToken: () => auth.appCheckToken(),
            onSessionEnd: (end) => void this.handleSessionEnd(end),
            onUpgradeRequired: () => {
              this.upgrade = true;
              this.emit();
            },
            onVerificationRequired: () => {
              this.verification = true;
              this.emit();
            },
          }
        : null;
    this.api = this.hooks && baseUrl ? createApiClient({ baseUrl, locale, buildId, fetch, retryDelaysMs, session: this.hooks }) : null;
    this.publicApi =
      auth && baseUrl
        ? createApiClient({
            baseUrl,
            locale,
            buildId,
            fetch,
            retryDelaysMs,
            session: { idToken: async () => null, refreshIdToken: async () => null, appCheckToken: () => auth.appCheckToken() },
          })
        : null;
    this.registrationApi =
      auth && baseUrl
        ? createApiClient({
            baseUrl,
            locale,
            buildId,
            fetch,
            retryDelaysMs,
            session: { idToken: () => auth.idToken(false), refreshIdToken: () => auth.idToken(true), appCheckToken: () => auth.appCheckToken() },
          })
        : null;
  }

  getState = (): SessionState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** 426 UPGRADE_REQUIRED was seen: the reload banner shows. */
  upgradeRequired = (): boolean => this.upgrade;

  /** 403 VERIFICATION_REQUIRED or ROLE_NOT_APPROVED was seen: the page goes to the verification status. */
  verificationRequired = (): boolean => this.verification;

  /** The verification page is open: the flag is cleared. */
  acknowledgeVerification(): void {
    if (!this.verification) return;
    this.verification = false;
    this.emit();
  }

  /** The Firebase user ID of the session (the owner of its form drafts), or null. */
  uid = (): string | null => this.currentUid;

  /**
   * A fetch for document uploads: the signed-in session's headers, token refresh and session ends, sent through the
   * given fetch (an upload with progress events) with its own timeout. Never retried. Null without sign-in.
   */
  uploadFetch(fetch: (request: Request) => Promise<Response>, timeoutMs: number): ((request: Request) => Promise<Response>) | null {
    const { locale, buildId } = this.options;
    return this.hooks ? createApiFetch({ locale, buildId, fetch, session: this.hooks, timeoutMs, retryDelaysMs: [] }) : null;
  }

  /** Follows Firebase: its first event decides between restoring the session and signed out. Safe to call again. */
  start(): void {
    const { auth } = this.options;
    if (this.started || !auth) return;
    this.started = true;
    // Back from a Google or Apple redirect: the user Firebase restores may have no account yet (resumeSocial decides).
    if (this.options.social?.redirectPending()) this.registering = true;
    auth.onUserChanged((uid) => {
      this.currentUid = uid;
      // A user created by sign-up has no account yet: GET /me would answer 401 and sign it out.
      if (this.registering && uid !== null) return;
      if (uid !== null) {
        void this.loadMe();
      } else if (!this.ending && this.state.status !== 'suspended' && !(this.state.status === 'signedOut')) {
        // Signed out elsewhere or by Firebase itself: the page follows.
        this.set({ status: 'signedOut' });
      }
    });
  }

  /** Email and password, then GET /me. Errors are generic: they never say whether the account exists. */
  async signIn(email: string, password: string, keepSignedIn: boolean): Promise<SignInResult> {
    const { auth } = this.options;
    if (!auth || !this.api) return { ok: false, error: 'unavailable' };
    // A sign-up left unfinished in this page no longer holds the session back.
    this.registering = false;
    try {
      await auth.signIn(email, password, keepSignedIn);
    } catch (error) {
      return { ok: false, error: error instanceof AuthFailure ? SIGN_IN_ERRORS[error.reason] : 'generic' };
    }
    await this.loadMe();
    await this.ending;
    switch (this.state.status) {
      case 'signedIn':
        this.dropGuestDrafts();
        return { ok: true };
      case 'suspended':
        return { ok: false, error: 'suspended' };
      case 'signedOut':
        return { ok: false, error: 'signedOut' };
      default:
        return { ok: false, error: 'generic' };
    }
  }

  /** Google or Apple: the provider sign-in, then the account. A redirect leaves the page (resumeSocial on its return). */
  async socialSignIn(provider: SocialProvider, mode: SocialMode): Promise<SocialOutcome> {
    const { social } = this.options;
    if (!social || !this.registrationApi) return 'unavailable';
    if (this.socialBusy) return 'busy';
    this.socialBusy = true;
    // Until the account is known, the new user is not read from GET /me (its 401 would sign it out).
    this.registering = true;
    try {
      return await this.afterSocial(provider, await social.signInWith(provider, mode));
    } finally {
      this.socialBusy = false;
    }
  }

  /** The page came back from a Google or Apple redirect: its outcome, or null when it did not. */
  async resumeSocial(): Promise<SocialOutcome | null> {
    const { social } = this.options;
    if (!social?.redirectPending() || !this.registrationApi) return null;
    this.registering = true;
    const result = await social.redirectResult();
    if (result) return this.afterSocial(result.provider, result);
    this.registering = false;
    if (this.currentUid) await this.loadMe();
    return null;
  }

  /** The names of a Google or Apple sign-in without an account yet (the short sign-up), or null. */
  socialSignup = (): SocialSignup | null => this.signup;

  /** A Google or Apple sign-in whose email has a password account: linked after the password sign-in. */
  pendingLink = (): { provider: SocialProvider; email: string | null } | null => this.link;

  /** After the password sign-in: links the kept credential. False when there was none or it could not be linked. */
  async linkSocial(): Promise<boolean> {
    if (!this.link || !this.options.social) return false;
    this.link = null;
    this.emit();
    return this.options.social.linkPending().catch(() => false);
  }

  /** The sign-in page was left without signing in: the kept credential goes. */
  dropLink(): void {
    if (!this.link) return;
    this.link = null;
    this.options.social?.forgetPending();
  }

  /** The short sign-up was left: the half-made Firebase user goes (the API's orphan purge is the safety net). */
  async abandonSocialSignup(): Promise<void> {
    if (!this.signup) return;
    this.signup = null;
    await this.options.account?.deleteCurrentUser().catch(() => {});
    await this.endRegistration(false);
  }

  private async afterSocial(provider: SocialProvider, result: SocialResult): Promise<SocialOutcome> {
    if (result.kind !== 'signedIn') {
      if (result.kind !== 'redirecting') this.registering = false;
      if (result.kind === 'accountExists') {
        this.link = { provider, email: result.email };
        this.emit();
        return 'link';
      }
      return result.kind;
    }
    let me;
    try {
      me = await call(this.registrationApi!.GET('/me'));
    } catch (error) {
      // 401 UNAUTHENTICATED with a token fresh from Firebase: the person has no Aqarati account yet.
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHENTICATED') {
        this.signup = { provider, firstName: result.firstName, lastName: result.lastName };
        this.emit();
        return 'signup';
      }
      await this.endRegistration(false);
      return error instanceof ApiError && error.kind !== 'response' ? 'network' : 'failed';
    }
    this.registering = false;
    if (me.user.account_state === 'deleted') {
      await this.signOut('signInAgain');
      return 'failed';
    }
    this.set({ status: 'signedIn', me });
    this.dropGuestDrafts();
    return me.user.account_state === 'otp_pending' ? 'otp' : me.user.account_state === 'locked' ? 'locked' : 'home';
  }

  /** Sign-up starts: the Firebase user it creates is not read from GET /me until endRegistration. */
  beginRegistration(): void {
    this.registering = true;
  }

  /**
   * Sign-up ends: registered, GET /me (otp_pending). Otherwise no Firebase user stays signed in (its deletion may
   * have failed) and the page is signed out.
   */
  async endRegistration(registered: boolean): Promise<void> {
    this.registering = false;
    this.signup = null;
    if (registered) {
      this.dropGuestDrafts();
      return this.loadMe();
    }
    await this.options.auth?.signOut().catch(() => {});
    this.set({ status: 'signedOut' });
  }

  /** GET /me again: the retry after an error, and after account changes. */
  refresh(): Promise<void> {
    return this.loadMe();
  }

  /** Ends the session: clean-up steps, drafts, then Firebase. Parallel calls sign out once. */
  signOut(reason: SignOutReason = 'signedOut', erasedOn?: string): Promise<void> {
    return this.end({ status: 'signedOut', reason, ...(erasedOn ? { erasedOn } : {}) });
  }

  /** The API ended the session (from the API wrapper). */
  handleSessionEnd(end: SessionEnd): Promise<void> {
    if (end === 'suspended') return this.end({ status: 'suspended' });
    return this.end({ status: 'signedOut', reason: end === 'revoked' ? 'revoked' : 'signInAgain' });
  }

  /** The suspension page was left: an ordinary signed-out page from now on. */
  acknowledgeSuspension(): void {
    if (this.state.status === 'suspended') this.set({ status: 'signedOut' });
  }

  /** Not waited for: a slow IndexedDB never delays the session. */
  private dropGuestDrafts(): void {
    void this.options.clearGuestDrafts?.().catch(() => {});
  }

  private loadMe(): Promise<void> {
    return (this.loading ??= this.fetchMe().finally(() => {
      this.loading = undefined;
    }));
  }

  private async fetchMe(): Promise<void> {
    if (!this.api) return;
    try {
      const me = await call(this.api.GET('/me'));
      if (this.ending) return;
      if (me.user.account_state === 'deleted') {
        await this.signOut('signInAgain');
        return;
      }
      this.set({ status: 'signedIn', me });
    } catch (error) {
      // A 401 or 403 that ends the session is already handled through the wrapper's hook.
      if (this.ending || this.state.status === 'signedOut' || this.state.status === 'suspended') return;
      if (!(error instanceof ApiError) && !(error instanceof AuthFailure)) throw error;
      this.set({ status: 'error' });
    }
  }

  private end(final: SessionState): Promise<void> {
    return (this.ending ??= this.runEnd(final).finally(() => {
      this.ending = undefined;
    }));
  }

  private async runEnd(final: SessionState): Promise<void> {
    const { auth, cleanups = () => [], clearDrafts } = this.options;
    for (const cleanup of cleanups()) {
      try {
        await cleanup();
      } catch {
        // A failed clean-up step never keeps the user signed in.
      }
    }
    this.verification = false;
    // Drafts hold personal data. Not waited for: a blocked IndexedDB delete never delays signing out.
    void clearDrafts?.().catch(() => {});
    try {
      await auth?.signOut();
    } catch {
      // Already signed out locally.
    }
    this.set(final);
  }

  private set(state: SessionState): void {
    this.state = state;
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
