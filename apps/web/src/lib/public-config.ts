// Browser settings read on the server at request time from the Cloud Run environment (apps/web/example.env), so
// one image serves every environment. All of them are public client values; none is a secret.

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  /** The customer tenant: staff accounts (admin tenant) cannot sign in here. */
  tenantId: string;
  /** reCAPTCHA Enterprise App Check, or null when it is off. */
  appCheck: { appId: string; siteKey: string } | null;
  /** Web push (T329): absent when this server has no push. */
  push?: { vapidKey: string; appId: string; messagingSenderId: string };
  /**
   * APP_ENV=development only (the local end-to-end server): the fixed test credential Google and Apple sign-in send to
   * Firebase instead of opening the provider, so the tests can stand in for Firebase. Real Firebase refuses it. Server
   * config only: the browser code holds no credential (e2e/onboarding/no-test-credential.spec.ts).
   */
  providerStub?: { google: string; apple: string };
  /** DEMO_BACKEND=1 only: this site's own origin answers the Firebase endpoints (auth emulator mode), see src/demo. */
  emulatorUrl?: string;
}

export interface PublicConfig {
  /** The API base URL the browser calls, or null when not configured. */
  apiBaseUrl: string | null;
  buildId: string;
  /** year.month.DDHHmm (src/lib/version.ts), compared with min_web_build. */
  buildVersion: string;
  /** null: sign-in is not available on this server. */
  firebase: FirebaseWebConfig | null;
}

type Env = Record<string, string | undefined>;

const FORMATS = {
  API_PUBLIC_ORIGIN: /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/,
  FIREBASE_API_KEY: /^AIza[0-9A-Za-z_-]{35}$/,
  FIREBASE_AUTH_DOMAIN: /^[a-z0-9-]+(\.[a-z0-9-]+)+$/,
  FIREBASE_PROJECT_ID: /^[a-z][a-z0-9-]{4,29}$/,
  FIREBASE_CUSTOMER_TENANT_ID: /^[A-Za-z0-9-]{1,64}$/,
  FIREBASE_APP_ID: /^1:[0-9]+:web:[0-9a-f]+$/,
  RECAPTCHA_SITE_KEY: /^[A-Za-z0-9_-]{40}$/,
  // The public key of the Firebase project's Web Push certificate: an uncompressed P-256 point, base64url.
  FCM_VAPID_PUBLIC_KEY: /^B[A-Za-z0-9_-]{86}$/,
  FIREBASE_MESSAGING_SENDER_ID: /^[0-9]{6,20}$/,
} as const;

type Name = keyof typeof FORMATS;

/** The values of names, or null when one is missing or malformed (named in a warning, never with its value). */
function read<N extends Name>(env: Env, names: readonly N[], what: string): Record<N, string> | null {
  const bad = names.filter((name) => !FORMATS[name].test(env[name] ?? ''));
  if (bad.length > 0) {
    if (names.some((name) => env[name])) console.warn(`web config: ${what} is off; missing or not valid: ${bad.join(', ')}`);
    return null;
  }
  return Object.fromEntries(names.map((name) => [name, env[name]!])) as Record<N, string>;
}

// WEB_BUILD_VERSION is set at build time (next.config.ts env): only this literal reference is replaced by its value.
export function publicConfig(env: Env = { ...process.env, WEB_BUILD_VERSION: process.env.WEB_BUILD_VERSION }): PublicConfig {
  const demo = env.DEMO_BACKEND === '1';
  // A demo build answers the API itself, so its own origin (https on the host, http on localhost) is the API origin.
  const api = demo && /^http:\/\/localhost:[0-9]+$/.test(env.API_PUBLIC_ORIGIN ?? '') ? { API_PUBLIC_ORIGIN: env.API_PUBLIC_ORIGIN! } : read(env, ['API_PUBLIC_ORIGIN'], 'the API');
  const firebase = api && read(env, ['FIREBASE_API_KEY', 'FIREBASE_AUTH_DOMAIN', 'FIREBASE_PROJECT_ID', 'FIREBASE_CUSTOMER_TENANT_ID'], 'sign-in');
  const appCheck = env.APP_CHECK_ENABLED === 'true' ? read(env, ['FIREBASE_APP_ID', 'RECAPTCHA_SITE_KEY'], 'App Check') : null;
  // Web push is on only with its public key set; the app and sender IDs are needed by Firebase Messaging.
  const push = firebase && env.FCM_VAPID_PUBLIC_KEY ? read(env, ['FCM_VAPID_PUBLIC_KEY', 'FIREBASE_APP_ID', 'FIREBASE_MESSAGING_SENDER_ID'], 'web push') : null;
  return {
    apiBaseUrl: api ? `${api.API_PUBLIC_ORIGIN}/api/v1` : null,
    buildId: env.BUILD_ID || 'local',
    buildVersion: env.WEB_BUILD_VERSION || '0',
    firebase: firebase && {
      apiKey: firebase.FIREBASE_API_KEY,
      authDomain: firebase.FIREBASE_AUTH_DOMAIN,
      projectId: firebase.FIREBASE_PROJECT_ID,
      tenantId: firebase.FIREBASE_CUSTOMER_TENANT_ID,
      appCheck: appCheck && { appId: appCheck.FIREBASE_APP_ID, siteKey: appCheck.RECAPTCHA_SITE_KEY },
      ...(push ? { push: { vapidKey: push.FCM_VAPID_PUBLIC_KEY, appId: push.FIREBASE_APP_ID, messagingSenderId: push.FIREBASE_MESSAGING_SENDER_ID } } : {}),
      ...(demo && api ? { emulatorUrl: api.API_PUBLIC_ORIGIN } : {}),
      ...(env.APP_ENV === 'development' ? { providerStub: { google: 'e2e-google-id-token', apple: 'e2e-apple-id-token' } } : {}),
    },
  };
}

const MEDIA_ORIGIN = /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/;
// Read on every listing render: a bad value is reported once per process.
let mediaWarned = false;

/**
 * MEDIA_PUBLIC_ORIGIN (the listing photo host, also in the CSP img-src), or null when it is not set or not an https
 * origin: photo URLs are then only checked for https.
 */
export function mediaPublicOrigin(env: Env = process.env): string | null {
  const value = env.MEDIA_PUBLIC_ORIGIN;
  if (!value) return null;
  if (MEDIA_ORIGIN.test(value)) return value;
  if (!mediaWarned) {
    mediaWarned = true;
    console.warn('web config: MEDIA_PUBLIC_ORIGIN is not a plain https origin; listing photos are only checked for https');
  }
  return null;
}

const MAPS_KEY = /^AIza[0-9A-Za-z_-]{35}$/;

/**
 * GOOGLE_MAPS_BROWSER_KEY: the browser Maps JavaScript key (referrer-restricted to the web origin), or null. Without
 * it the listing page shows the place as text and loads no map.
 */
export function mapsBrowserKey(env: Env = process.env): string | null {
  const value = env.GOOGLE_MAPS_BROWSER_KEY;
  if (!value) return null;
  if (MAPS_KEY.test(value)) return value;
  console.warn('web config: GOOGLE_MAPS_BROWSER_KEY is not valid; listing pages show no map');
  return null;
}

const MAP_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * GOOGLE_MAPS_MAP_ID: the Map ID of the results map (its style is set in the Google Cloud console), or null: the map
 * then uses the default style.
 */
export function mapsMapId(env: Env = process.env): string | null {
  const value = env.GOOGLE_MAPS_MAP_ID;
  if (!value) return null;
  if (MAP_ID.test(value)) return value;
  console.warn('web config: GOOGLE_MAPS_MAP_ID is not valid; the results map uses the default style');
  return null;
}
