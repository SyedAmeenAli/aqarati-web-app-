'use client';

import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { SessionState } from '../../state/guards';
import type { Locale } from '../../lib/locale';
import type { PublicConfig } from '../../lib/public-config';
import { storeFor } from '../../state/session';

export interface AccountMenuTexts {
  signIn: string;
  account: string;
  accountMenu: string;
  signOut: string;
  createAccount: string;
}

const LOADING: SessionState = { status: 'loading' };

/** The account menu of the public header, from the page's session store (Firebase SDK + GET /me). */
export function AccountMenu({ locale, config, texts, fallback }: { locale: Locale; config: PublicConfig; texts: AccountMenuTexts; fallback: ReactNode }) {
  const store = storeFor(config, locale);
  useEffect(() => store.start(), [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState, () => LOADING);
  if (state.status !== 'signedIn') return fallback;
  return (
    <details className="account-menu">
      <summary>{texts.account}</summary>
      <ul>
        <li>
          <a href={`/${locale}/account`}>{texts.accountMenu}</a>
        </li>
        <li>
          <button type="button" className="account-menu__sign-out" onClick={() => void store.signOut()}>
            {texts.signOut}
          </button>
        </li>
      </ul>
    </details>
  );
}
