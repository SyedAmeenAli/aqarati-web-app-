'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { guard, type Area } from '../../state/guards';
import { useSession } from '../../state/session';

/** Runs the guards of an area (src/state/guards.ts) and shows the page, a redirect, a wait or a notice. */
export function SessionGate({ area, children }: { area: Area; children: ReactNode }) {
  const { state, store, locale, texts } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const result = guard(state, area, locale, pathname);
  const t = texts.session;

  useEffect(() => {
    // The return path keeps the query (for example a results page), read in the browser when the redirect happens.
    const redirect = guard(state, area, locale, `${pathname}${window.location.search}`);
    if (redirect.kind === 'redirect') router.replace(redirect.to);
  }, [state, area, locale, pathname, router]);

  switch (result.kind) {
    case 'allow':
      return children;
    case 'retry':
      return (
        <section aria-labelledby="session-retry">
          <h1 id="session-retry">{t.retryTitle}</h1>
          <p>{t.retryBody}</p>
          <button type="button" className="button" onClick={() => void store.refresh()}>
            {t.retry}
          </button>
        </section>
      );
    case 'block': {
      const finish = result.notice === 'finishPhoneVerification';
      return (
        <section aria-labelledby="session-block">
          <h1 id="session-block">{finish ? t.finishPhoneVerificationTitle : t.accountLockedTitle}</h1>
          <p>{finish ? t.finishPhoneVerificationBody : t.accountLockedBody}</p>
          {finish && (
            <p>
              <Link prefetch={false} className="button" href={`/${locale}/verify-phone`}>
                {t.verifyPhone}
              </Link>
            </p>
          )}
          <button type="button" className="button button--secondary" onClick={() => void store.signOut()}>
            {t.signOut}
          </button>
        </section>
      );
    }
    default:
      return (
        <p role="status" aria-busy="true">
          {t.loading}
        </p>
      );
  }
}
