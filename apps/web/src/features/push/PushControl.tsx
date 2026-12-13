'use client';

import { useSyncExternalStore } from 'react';
import { useSession } from '../../state/session';
import type { PushState } from './state';

const BUSY: ReadonlySet<PushState> = new Set(['prompting', 'registering']);

/**
 * "Notify me" (T329), on the notifications and account pages. The browser prompt opens only from this button; once
 * the site is blocked, the text explains how to allow it in the browser and nothing asks again.
 */
export function PushControl() {
  const { push, texts } = useSession();
  const state = useSyncExternalStore(push.subscribe, push.state, (): PushState => 'unavailable');
  if (state === 'unavailable') return null;
  const t = texts.push;
  const message: Record<Exclude<PushState, 'unavailable' | 'idle'>, string> = {
    unsupported: t.unsupported,
    prompting: t.prompting,
    registering: t.registering,
    granted: t.granted,
    denied: t.denied,
    failed: t.failed,
  };
  const showButton = state === 'idle' || state === 'failed' || BUSY.has(state);
  return (
    <section className="account-section push-control" aria-labelledby="push-title">
      <h2 id="push-title">{t.title}</h2>
      {state === 'idle' && <p>{t.body}</p>}
      <p role="status" className={state === 'denied' || state === 'failed' ? 'notice notice--error' : state === 'idle' ? 'visually-hidden' : 'notice'}>
        {state === 'idle' ? '' : message[state]}
      </p>
      {showButton && (
        <button type="button" className="button" disabled={BUSY.has(state)} aria-busy={BUSY.has(state)} onClick={() => void push.optIn()}>
          {state === 'failed' ? t.retry : t.notifyMe}
        </button>
      )}
    </section>
  );
}
