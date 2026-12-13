'use client';

import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { PublicConfig } from '../../lib/public-config';
import type { ContactTarget } from './contact';
import type { PrimaryAction } from './primary';

// The signed-in actions load only when the browser is idle, as their own chunk (with the session, as the header's
// account menu): the public page's first load stays small and its HTML is the same for every visitor.
const SignedInActions = lazy(() => import('./SignedInActions').then((module) => ({ default: module.SignedInActions })));

export interface ContactTexts {
  call: string;
  whatsapp: string;
  /** Listings only: "Schedule a viewing". */
  book?: string;
  contact: Messages['contact'];
  booking?: Messages['booking'];
  calendar?: Messages['calendar'];
}

/**
 * Call and WhatsApp (and, on a listing, Schedule a viewing) of a public page. The server and a signed-out visitor
 * get links to sign in with this page as the return path, and nothing is recorded; a signed-in visitor gets the
 * actions of SignedInActions. `hint` ("Sign in to call…") is shown only while signed out. `before` holds the page's own
 * first action (Engage, Book), rendered as given while signed out; `primary` is that action for a signed-in visitor
 * (a button that opens its form under the actions).
 */
export function ContactActions({
  locale,
  config,
  target,
  signInHref,
  hint,
  texts,
  before,
  primary,
}: {
  locale: Locale;
  config: PublicConfig;
  target: ContactTarget;
  signInHref: string;
  hint: string;
  texts: ContactTexts;
  before?: ReactNode;
  primary?: PrimaryAction;
}) {
  const [load, setLoad] = useState(false);
  const signedOut = (
    <>
      <p>{hint}</p>
      <ul className="listing-actions__list">
        {before}
        {[texts.call, texts.whatsapp].map((label) => (
          <li key={label}>
            <a className="button button--secondary" href={signInHref}>
              {label}
            </a>
          </li>
        ))}
        {texts.book ? (
          <li>
            <a className="button" href={signInHref}>
              {texts.book}
            </a>
          </li>
        ) : null}
      </ul>
    </>
  );
  useEffect(() => {
    if (!config.firebase || !config.apiBaseUrl) return;
    const start = () => setLoad(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(start, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(start, 1500);
    return () => window.clearTimeout(id);
  }, [config]);
  if (!load) return signedOut;
  return (
    <Suspense fallback={signedOut}>
      <SignedInActions locale={locale} config={config} target={target} texts={texts} before={before} primary={primary} fallback={signedOut} />
    </Suspense>
  );
}
