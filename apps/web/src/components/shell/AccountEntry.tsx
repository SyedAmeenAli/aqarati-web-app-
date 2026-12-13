'use client';

import { lazy, Suspense, useEffect, useState } from 'react';
import type { Locale } from '../../lib/locale';
import type { PublicConfig } from '../../lib/public-config';
import type { AccountMenuTexts } from './AccountMenu';

// The session (Firebase SDK) is loaded only when the browser is idle, as its own chunk: the public pages' first
// load stays small, and their HTML is the same for every visitor (the CDN may keep it).
const AccountMenu = lazy(() => import('./AccountMenu').then((module) => ({ default: module.AccountMenu })));

/** "Sign in" on the server and at first paint; the account menu once a saved session is found. */
export function AccountEntry({ locale, config, texts }: { locale: Locale; config: PublicConfig; texts: AccountMenuTexts }) {
  const [load, setLoad] = useState(false);
  const signIn = (
    <>
      <a className="site-header__account site-header__account--ghost" href={`/${locale}/sign-in`}>
        {texts.signIn}
      </a>
      <a className="site-header__account" href={`/${locale}/signup`}>
        {texts.createAccount}
      </a>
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
  if (!load) return signIn;
  return (
    <Suspense fallback={signIn}>
      <AccountMenu locale={locale} config={config} texts={texts} fallback={signIn} />
    </Suspense>
  );
}
