import type { BrowserContext, Request, Route } from '@playwright/test';
import { AccountBackend } from '../account/fake-account';

// Web push stand-ins (T329) on top of the account stand-ins: Firebase Installations and FCM registrations answered
// in the browser, the Push API's subscription faked (headless Chromium has no push service), and POST /me/devices.
// The browser prompt is counted, and answered "denied" when a test asks. Synthetic values only.

/** The local server with the push settings (playwright.config.ts); the other servers have no push. */
export const PUSH_PORT = 3106;
export const PUSH_URL = `http://localhost:${PUSH_PORT}`;
export const FAKE_FCM_TOKEN = 'fcm-token-sample-1';
/** A made-up key in the VAPID format (65-byte P-256 point, base64url), built here so no key-shaped text is committed. */
export const PUSH_SETTINGS = {
  FCM_VAPID_PUBLIC_KEY: `BA${'A'.repeat(85)}`,
  FIREBASE_APP_ID: '1:100000000001:web:0a1b2c3d4e5f6a7b',
  FIREBASE_MESSAGING_SENDER_ID: '100000000001',
};

export class PushBackend extends AccountBackend {
  readonly devices: { fcm_token: string; platform: string }[] = [];
  readonly fcmRequests: { method: string; url: string }[] = [];

  override async install(context: BrowserContext, { answer }: { answer?: 'denied' } = {}) {
    await super.install(context);
    await context.addInitScript((deny) => {
      const w = window as unknown as { __pushPrompts: number; __cspViolations: string[] };
      w.__pushPrompts = 0;
      w.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (event) => w.__cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`));
      if (typeof Notification !== 'undefined') {
        // Headless Chromium reports "denied" until a test grants the permission; a real browser starts at "default".
        const real = Object.getOwnPropertyDescriptor(Notification, 'permission')?.get?.bind(Notification) ?? (() => 'default');
        let answered: NotificationPermission | null = null;
        Object.defineProperty(Notification, 'permission', { configurable: true, get: () => answered ?? (real() === 'granted' ? 'granted' : 'default') });
        const ask = Notification.requestPermission.bind(Notification);
        Notification.requestPermission = (async () => {
          w.__pushPrompts++;
          answered = deny ? 'denied' : await ask();
          return answered;
        }) as typeof Notification.requestPermission;
      }
      if (typeof PushManager !== 'undefined') {
        let subscription: PushSubscription | null = null;
        const key = (size: number) => new Uint8Array(size).fill(7).buffer;
        PushManager.prototype.subscribe = async () =>
          (subscription = {
            endpoint: 'https://fcm.googleapis.com/fcm/send/sample-endpoint',
            expirationTime: null,
            options: { userVisibleOnly: true, applicationServerKey: null },
            getKey: (name: string) => key(name === 'auth' ? 16 : 65),
            toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/sample-endpoint' }),
            unsubscribe: async () => ((subscription = null), true),
          } as unknown as PushSubscription);
        PushManager.prototype.getSubscription = async () => subscription;
      }
    }, answer === 'denied');

    const cors = (request: Request) => ({ ...this.headers(request), 'access-control-allow-headers': '*' });
    const fcm = async (route: Route, body: unknown) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(request) });
      this.fcmRequests.push({ method: request.method(), url: request.url() });
      return route.fulfill({ status: 200, headers: cors(request), body: JSON.stringify(body) });
    };
    await context.route('https://firebaseinstallations.googleapis.com/**', (route) =>
      fcm(route, {
        name: 'projects/aqarati-e2e/installations/fid-sample',
        fid: 'fid-sample-0000000000',
        refreshToken: 'installation-refresh-sample',
        authToken: { token: 'installation-auth-sample', expiresIn: '604800s' },
      }),
    );
    await context.route('https://fcmregistrations.googleapis.com/**', (route) =>
      fcm(route, route.request().method() === 'POST' ? { token: FAKE_FCM_TOKEN } : {}),
    );
    await context.route(/^https:\/\/[^/]+\/api\/v1\/me\/devices$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
      if (!request.headers()['authorization'] || !request.headers()['idempotency-key']) return this.answer(route, 401, undefined);
      this.devices.push(request.postDataJSON() as { fcm_token: string; platform: string });
      return this.answer(route, 204, undefined);
    });
  }

  /** Registration calls to FCM with this method (POST: token created, DELETE: token deleted). */
  fcm(method: string) {
    return this.fcmRequests.filter((request) => request.method === method && request.url.includes('fcmregistrations'));
  }
}
