'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { call } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { useSession } from '../../state/session';
import { lookupProblem } from './invitation';
import { LazySignUpForm } from './LazySignUpForm';
import { duration } from './wait';

type Preview = components['schemas']['InvitationPreview'];

/** A token as the API issues it (32 random bytes, base64url, the contract's pattern); anything else is not sent. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * An invitation link (P5-D17): the invited company, then a new account accepted with POST /invitations/{token}/
 * accept. Unknown, used, expired and revoked links get one message; a rate-limited lookup can be tried again once
 * the API's wait (Retry-After) is over. A signed-in visitor is asked to sign out first: the invitation creates a new
 * account.
 */
export function InvitationView({ token }: { token: string }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.onboarding.invite;
  const [preview, setPreview] = useState<Preview | 'invalid' | 'rateLimited' | 'error' | null>(TOKEN.test(token) ? null : 'invalid');
  const [attempt, setAttempt] = useState(0);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let live = true;
    if (!TOKEN.test(token) || !store.publicApi) return;
    call(store.publicApi.GET('/invitations/{token}', { params: { path: { token } } })).then(
      (answer) => live && setPreview(answer),
      (error) => {
        if (!live) return;
        const { problem, retryAfterSeconds } = lookupProblem(error);
        const at = Date.now();
        setNow(at);
        setRetryAt(retryAfterSeconds === undefined ? 0 : at + retryAfterSeconds * 1000);
        setPreview(problem);
      },
    );
    return () => {
      live = false;
    };
  }, [store, token, attempt]);

  // The wait before Try again, from the API (never shortened here).
  useEffect(() => {
    if (retryAt <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [retryAt, now]);

  if (preview === 'invalid') {
    return (
      <section aria-labelledby="invite-title">
        <h1 id="invite-title">{t.invalidTitle}</h1>
        <p>{t.invalidBody}</p>
        <Link prefetch={false} href={`/${locale}`}>{t.backToStart}</Link>
      </section>
    );
  }
  if (preview === 'error' || preview === 'rateLimited') {
    const left = Math.max(0, Math.ceil((retryAt - now) / 1000));
    return (
      <section aria-labelledby="invite-title">
        <h1 id="invite-title">{t.title}</h1>
        <p className="notice notice--error">{preview === 'rateLimited' ? texts.onboarding.problems.rateLimited : t.loadError}</p>
        <button
          type="button"
          className="button"
          disabled={left > 0}
          onClick={() => {
            setPreview(null);
            setAttempt(attempt + 1);
          }}
        >
          {left > 0 ? t.retryIn.replace('{time}', duration(left, locale, texts.onboarding.otp)) : texts.onboarding.form.retry}
        </button>
      </section>
    );
  }
  if (preview === null || state.status === 'loading') {
    return (
      <p role="status" aria-busy="true">
        {t.loading}
      </p>
    );
  }
  const signedIn = state.status === 'signedIn' && state.me.user.account_state !== 'otp_pending';
  return (
    <section aria-labelledby="invite-title">
      <h1 id="invite-title">{t.title}</h1>
      <p>{t.subtitle}</p>
      <div className="notice">
        <h2>{t.companyHeading}</h2>
        <p className="account-name">{preview.company_name}</p>
        {preview.service_categories.length > 0 && (
          <p>
            {t.services.replace(
              '{list}',
              preview.service_categories.map((key) => t.categories[key as keyof typeof t.categories] ?? key).join(t.listSeparator),
            )}
          </p>
        )}
        <p>
          {t.sentTo.split('{hint}').flatMap((part, index) =>
            index === 0 ? [part] : [<bdi key={index} dir="ltr">{preview.email_hint}</bdi>, part],
          )}
        </p>
      </div>
      {signedIn ? (
        <>
          <h2>{t.signedInTitle}</h2>
          <p>{t.signedInBody}</p>
          <button type="button" className="button button--secondary" onClick={() => void store.signOut()}>
            {t.signOut}
          </button>
        </>
      ) : (
        <LazySignUpForm invitation={{ token, emailHint: preview.email_hint }} />
      )}
    </section>
  );
}
