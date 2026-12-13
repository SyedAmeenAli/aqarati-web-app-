import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Runs public/firebase-messaging-sw.js in a sandbox with stand-ins for the service worker globals, so its handlers
// and its link guard are tested exactly as shipped (the file is plain JavaScript, not bundled).

export const ORIGIN = 'https://www.example.test';
const SOURCE = readFileSync(new URL('../../public/firebase-messaging-sw.js', import.meta.url), 'utf8');

export interface FakeClient {
  url: string;
  visibilityState: 'visible' | 'hidden';
  focused: boolean;
  messages: unknown[];
  postMessage(message: unknown, transfer?: { postMessage(value: unknown): void }[]): void;
  focus(): Promise<FakeClient>;
}

/**
 * A window of the site. answers: the page shows the toast and confirms on the message's port (a session page with
 * PushMessages); false: a page without the listener (a public page), which never answers.
 */
export function fakeClient(url: string, visibilityState: 'visible' | 'hidden' = 'hidden', { answers = true } = {}): FakeClient {
  const client: FakeClient = {
    url,
    visibilityState,
    focused: false,
    messages: [],
    postMessage: (message, transfer) => {
      client.messages.push(message);
      if (answers) transfer?.[0]?.postMessage('shown');
    },
    focus: async () => {
      client.focused = true;
      return client;
    },
  };
  return client;
}

export interface Shown {
  title: string;
  options: { body?: string; data?: { link?: string }; tag?: string };
}

export function loadWorker(windows: FakeClient[] = []) {
  const handlers = new Map<string, (event: unknown) => void>();
  const shown: Shown[] = [];
  const opened: string[] = [];
  const stored: string[] = [];
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
    registration: { showNotification: async (title: string, options: Shown['options']) => void shown.push({ title, options }) },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url: string) => {
        opened.push(url);
        return null;
      },
      claim: async () => {},
    },
    skipWaiting: async () => {},
  };
  // Any storage use by the worker would show up here: it must never keep a payload.
  const trap = new Proxy({}, { get: (_, name) => (stored.push(String(name)), () => undefined) });
  const context: Record<string, unknown> = { self, URL, MessageChannel, setTimeout, clearTimeout, caches: trap, indexedDB: trap, console };
  runInNewContext(SOURCE, context);

  async function dispatch(type: string, event: Record<string, unknown>) {
    const pending: Promise<unknown>[] = [];
    handlers.get(type)?.({ ...event, waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
  }

  return {
    handlers,
    shown,
    opened,
    stored,
    guard: context.safePushLink as (link: unknown, origin: string) => string,
    push: (payload: unknown) =>
      dispatch('push', { data: payload === undefined ? null : { json: () => (typeof payload === 'string' ? JSON.parse(payload) : payload) } }),
    click: (link: unknown) => {
      const notification = { data: { link }, closed: false, close: () => (notification.closed = true) };
      return dispatch('notificationclick', { notification }).then(() => notification);
    },
  };
}
