'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSession } from '../../state/session';
import { safePushLink } from './link';

type Toast = { title: string; body: string; link: string };

/**
 * Pushes that arrive while a tab of the site is visible (T329): the service worker hands them to the page, which
 * shows them as a toast (kept until dismissed), confirms on the message's port and asks for the notifications and
 * the unread count again. Pages without this listener (public pages) never confirm, so the worker notifies.
 */
export function PushMessages() {
  const { state, texts } = useSession();
  const client = useQueryClient();
  const [toast, setToast] = useState<Toast | null>(null);
  const signedIn = state.status === 'signedIn';

  useEffect(() => {
    if (!signedIn || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as Partial<Toast & { type: string }> | null;
      if (event.origin !== location.origin || data?.type !== 'aqarati:push' || typeof data.title !== 'string') return;
      setToast({ title: data.title, body: typeof data.body === 'string' ? data.body : '', link: safePushLink(data.link, location.origin) });
      // Shown here: the worker shows no notification (without this answer it does, after 1 s).
      event.ports[0]?.postMessage('shown');
      void client.invalidateQueries({ queryKey: ['notifications'] });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [signedIn, client]);

  if (!signedIn || !toast) return null;
  const t = texts.push;
  return (
    <div className="toast" role="status" aria-label={t.toastLabel}>
      <p className="toast__title">{toast.title}</p>
      {toast.body && <p className="toast__body">{toast.body}</p>}
      <div className="toast__actions">
        <a className="button button--secondary" href={toast.link}>
          {t.toastOpen}
        </a>
        <button type="button" className="button button--secondary" onClick={() => setToast(null)}>
          {t.toastDismiss}
        </button>
      </div>
    </div>
  );
}
