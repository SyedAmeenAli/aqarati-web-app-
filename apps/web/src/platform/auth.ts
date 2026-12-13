/** Why Firebase refused, in the mobile app's terms. Every wrong-email or wrong-password answer is invalidCredentials. */
export type AuthFailureReason = 'invalidCredentials' | 'accountUnavailable' | 'sessionExpired' | 'tooManyRequests' | 'network' | 'unknown';

export class AuthFailure extends Error {
  constructor(readonly reason: AuthFailureReason) {
    super(reason);
    this.name = 'AuthFailure';
  }
}

const REASONS: Record<string, AuthFailureReason> = {
  'auth/invalid-credential': 'invalidCredentials',
  'auth/invalid-login-credentials': 'invalidCredentials',
  'auth/wrong-password': 'invalidCredentials',
  'auth/user-not-found': 'invalidCredentials',
  'auth/invalid-email': 'invalidCredentials',
  'auth/missing-password': 'invalidCredentials',
  'auth/tenant-id-mismatch': 'invalidCredentials',
  // Sign-up: never says that the address already has an account.
  'auth/email-already-in-use': 'invalidCredentials',
  'auth/user-disabled': 'accountUnavailable',
  'auth/user-token-expired': 'sessionExpired',
  'auth/too-many-requests': 'tooManyRequests',
  'auth/network-request-failed': 'network',
};

/** Maps a Firebase Authentication error code. */
export function authFailureReason(code: string): AuthFailureReason {
  return REASONS[code] ?? 'unknown';
}

/**
 * The sign-in provider as the session sees it (Firebase in the browser, a fake in tests). Tokens never leave it
 * except as the return value of idToken and appCheckToken, read per API call.
 */
export interface AuthPort {
  /** Called with the current user's ID (or null) once at start, then on every sign-in and sign-out. */
  onUserChanged(listener: (uid: string | null) => void): () => void;
  /** keepSignedIn: IndexedDB persistence; otherwise session persistence, cleared when the tab closes. Throws AuthFailure. */
  signIn(email: string, password: string, keepSignedIn: boolean): Promise<void>;
  signOut(): Promise<void>;
  /** null when signed out. forceRefresh: a new token from Firebase; throws AuthFailure when it refuses or fails. */
  idToken(forceRefresh: boolean): Promise<string | null>;
  /** null when App Check is off. */
  appCheckToken(): Promise<string | null>;
}

/** The account calls of sign-up and password reset (Firebase in the browser, a fake in tests). */
export interface AccountPort {
  /** Sign-up: creates the Firebase user on the customer tenant and signs it in (tab persistence). Throws AuthFailure. */
  createAccount(email: string, password: string): Promise<void>;
  /** Best effort after sign-up, as on mobile; languageCode: the page's language. */
  sendEmailVerification(languageCode: string): Promise<void>;
  /** Removes the signed-in Firebase user (a sign-up the API refused), so the email can be used again. */
  deleteCurrentUser(): Promise<void>;
  /** Firebase's reset email, in the page's language. Throws AuthFailure. */
  sendPasswordReset(email: string, languageCode: string): Promise<void>;
}

/** Re-authentication and how the signed-in user is kept (the account page and idle sign-out). */
export interface SecurityPort {
  /** true only when the user is found kept with "keep me signed in" (IndexedDB); false for this tab only or unknown. */
  keepSignedIn(): Promise<boolean>;
  /** Confirms the signed-in user's password with Firebase (a fresh sign-in time for the API). Throws AuthFailure. */
  reauthenticate(password: string): Promise<void>;
}

/** Google and Apple sign-in for end users (T365, as the mobile app's T342). */
export type SocialProvider = 'google' | 'apple';
/** A popup on desktop; a full-page redirect on phones, tablets and iOS Safari (popups are unreliable there). */
export type SocialMode = 'popup' | 'redirect';

/**
 * What a Google or Apple sign-in gave: a signed-in Firebase user (with the names the provider shared), an email that
 * already has a password account (the credential is kept for linking), the page leaving for a redirect, or a failure.
 */
export type SocialResult =
  | { kind: 'signedIn'; firstName: string; lastName: string }
  | { kind: 'accountExists'; email: string | null }
  | { kind: 'redirecting' }
  | { kind: 'cancelled' | 'network' | 'unavailable' | 'failed' };

export interface SocialPort {
  signInWith(provider: SocialProvider, mode: SocialMode): Promise<SocialResult>;
  /** A redirect sign-in started in this tab and is on its way back to this page. */
  redirectPending(): boolean;
  /** The result of the redirect sign-in that brought this page back, read once; null when there is none. */
  redirectResult(): Promise<(SocialResult & { provider: SocialProvider }) | null>;
  /** Links the kept Google or Apple credential to the user who just signed in with the password. */
  linkPending(): Promise<boolean>;
  /** Drops the kept credential (the sign-in page was left). */
  forgetPending(): void;
}

const SOCIAL_KINDS: Record<string, 'cancelled' | 'network' | 'unavailable'> = {
  'auth/popup-closed-by-user': 'cancelled',
  'auth/cancelled-popup-request': 'cancelled',
  'auth/user-cancelled': 'cancelled',
  'auth/network-request-failed': 'network',
  'auth/operation-not-allowed': 'unavailable',
  'auth/unauthorized-domain': 'unavailable',
  'auth/invalid-oauth-provider': 'unavailable',
};

/** Maps a Firebase error code of a Google or Apple sign-in. */
export function socialResultKind(code: string): 'cancelled' | 'network' | 'unavailable' | 'failed' {
  return SOCIAL_KINDS[code] ?? 'failed';
}

/** Popup or redirect for this browser (iPadOS Safari reports a Mac: its touch points tell them apart). */
export function socialMode(userAgent: string, maxTouchPoints: number): SocialMode {
  if (/iPhone|iPad|iPod|Android|Mobile/.test(userAgent)) return 'redirect';
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1 ? 'redirect' : 'popup';
}
