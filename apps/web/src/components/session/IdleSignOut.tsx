'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { IdleSettings } from '../../lib/idle-config';
import type { SecurityPort } from '../../platform/auth';
import type { SessionState } from '../../state/guards';
import { IDLE_TEST_KEY, IdleTimer, idleApplies, idleLimitMs } from '../../state/idle';
import type { SessionStore } from '../../state/session-store';

export interface IdleTexts {
  title: string;
  body: string;
  stay: string;
}

const LOADING: SessionState = { status: 'loading' };
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/** The test hook's value for this tab, or null (src/state/idle.ts: shorten-only, outside production only). */
function testSeconds(): string | null {
  try {
    return sessionStorage.getItem(IDLE_TEST_KEY);
  } catch {
    return null;
  }
}

/**
 * Idle sign-out for a session kept for this tab only: input resets the period while the page is visible; 60 s
 * before the end a warning asks whether the user is still there; at the end the session signs out (drafts and the
 * query cache go with it). Renders the warning only.
 */
export function IdleSignOut({ store, security, settings, texts }: { store: SessionStore; security: SecurityPort | null; settings: IdleSettings; texts: IdleTexts }) {
  const state = useSyncExternalStore(store.subscribe, store.getState, () => LOADING);
  const signedIn = state.status === 'signedIn';
  const uid = signedIn ? store.uid() : null;
  /** The persistence of this user's session once known (no timer before that); an unknown one counts as tab-only. */
  const [known, setKnown] = useState<{ uid: string; keep: boolean } | null>(null);
  const applies = uid !== null && known?.uid === uid && idleApplies(state, known.keep);
  const [warning, setWarning] = useState(false);
  const timer = useRef<IdleTimer | null>(null);
  const stay = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (uid === null) return;
    let live = true;
    void (security?.keepSignedIn() ?? Promise.resolve(false)).then(
      (keep) => live && setKnown({ uid, keep }),
      () => live && setKnown({ uid, keep: false }),
    );
    return () => {
      live = false;
    };
  }, [uid, security]);

  useEffect(() => {
    if (!applies) return;
    const idle = new IdleTimer({
      limitMs: idleLimitMs(settings, testSeconds()),
      onWarning: () => setWarning(true),
      onActive: () => setWarning(false),
      onIdle: () => {
        setWarning(false);
        void store.signOut('idle');
      },
    });
    timer.current = idle;
    const input = () => idle.input();
    const visibility = () => idle.visibilityChanged(document.visibilityState === 'visible');
    for (const name of INPUT_EVENTS) window.addEventListener(name, input, { capture: true, passive: true });
    document.addEventListener('visibilitychange', visibility);
    idle.start();
    if (document.visibilityState !== 'visible') idle.visibilityChanged(false);
    return () => {
      idle.stop();
      timer.current = null;
      for (const name of INPUT_EVENTS) window.removeEventListener(name, input, { capture: true });
      document.removeEventListener('visibilitychange', visibility);
      setWarning(false);
    };
  }, [applies, settings, store]);

  useEffect(() => {
    if (warning) stay.current?.focus();
  }, [warning]);

  if (!warning) return null;
  return (
    <div className="idle-warning" role="alertdialog" aria-labelledby="idle-title" aria-describedby="idle-body">
      <h2 id="idle-title">{texts.title}</h2>
      <p id="idle-body">{texts.body}</p>
      <button ref={stay} type="button" className="button" onClick={() => timer.current?.input()}>
        {texts.stay}
      </button>
    </div>
  );
}
