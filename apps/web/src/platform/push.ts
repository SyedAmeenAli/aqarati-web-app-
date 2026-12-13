// Web push in the browser (T329): the service worker public/firebase-messaging-sw.js (scope "/") and Firebase
// Messaging, loaded only when a push call is made (never on page load). Notification.requestPermission is called
// only by requestPermission(), which the "Notify me" click alone reaches (src/features/push/controller.ts).
import type { FirebaseApp } from '@firebase/app';
import type { PushPort } from '../features/push/controller';
import type { Permission } from '../features/push/state';

export const PUSH_WORKER = '/firebase-messaging-sw.js';

/** Service worker, Push API and notifications (older iOS Safari outside an installed web app has none). */
export function browserHasPush(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function permission(): Permission {
  return browserHasPush() ? (Notification.permission as Permission) : 'default';
}

export function browserPushPort(vapidKey: string, app: () => Promise<FirebaseApp>): PushPort {
  let loading: Promise<{ sdk: typeof import('@firebase/messaging'); messaging: import('@firebase/messaging').Messaging }> | undefined;
  const messaging = () =>
    (loading ??= Promise.all([app(), import('@firebase/messaging')]).then(([firebaseApp, sdk]) => ({ sdk, messaging: sdk.getMessaging(firebaseApp) })));
  const worker = () => navigator.serviceWorker.register(PUSH_WORKER, { scope: '/', updateViaCache: 'none' });

  return {
    // The browser APIs only, so a page load fetches no Firebase code; the SDK's own check runs in getToken.
    supported: async () => browserHasPush(),
    permission,
    async requestPermission() {
      return (await Notification.requestPermission()) as Permission;
    },
    async getToken() {
      const { isSupported } = await import('@firebase/messaging');
      if (!(await isSupported())) throw new Error('web push is not supported here');
      const [registration, { sdk, messaging: instance }] = await Promise.all([worker(), messaging()]);
      return sdk.getToken(instance, { vapidKey, serviceWorkerRegistration: registration });
    },
    // On an instance that never ran getToken the SDK would register the worker again at its own default scope:
    // with the permission, the scope-"/" registration is bound first (no prompt); without it, the subscription is
    // dropped directly (FCM can no longer reach this browser either way).
    async deleteToken() {
      if (permission() !== 'granted') {
        const registration = await navigator.serviceWorker.getRegistration('/');
        await (await registration?.pushManager.getSubscription())?.unsubscribe();
        return;
      }
      const [registration, { sdk, messaging: instance }] = await Promise.all([worker(), messaging()]);
      await sdk.getToken(instance, { vapidKey, serviceWorkerRegistration: registration });
      await sdk.deleteToken(instance);
    },
  };
}
