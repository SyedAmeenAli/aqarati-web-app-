'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { AuthFailure } from '../../platform/auth';
import { useSession } from '../../state/session';
import { Field } from './Field';

const noSubscription = () => () => {};

/**
 * Firebase's password reset email (customer tenant). The same message whether or not an account has the address;
 * the reset itself happens on Firebase's page.
 */
export function ForgotForm() {
  const { account, locale, texts } = useSession();
  const t = texts.onboarding.forgot;
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  // False in the server HTML and while hydrating: the field waits, so nothing typed is lost.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [problem, setProblem] = useState<'emailInvalid' | 'rateLimited' | 'network' | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || busy) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setProblem('emailInvalid');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await account.sendPasswordReset(email.trim().toLowerCase(), locale);
      setSent(true);
    } catch (error) {
      const reason = error instanceof AuthFailure ? error.reason : 'unknown';
      // Throttling and no connection are said; anything else (an unknown address included) looks like success.
      if (reason === 'tooManyRequests') setProblem('rateLimited');
      else if (reason === 'network') setProblem('network');
      else setSent(true);
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="forgot-title">
      <h1 id="forgot-title">{t.title}</h1>
      <p>{t.body}</p>
      {sent ? (
        <>
          <p role="status" className="notice">
            {t.sent}
          </p>
          <button
            type="button"
            className="button button--secondary"
            onClick={() => {
              setSent(false);
              setEmail('');
            }}
          >
            {t.differentEmail}
          </button>
        </>
      ) : (
        <form className="form" method="post" noValidate onSubmit={onSubmit} aria-busy={busy}>
          <div role="alert" className={problem && problem !== 'emailInvalid' ? 'notice notice--error' : undefined}>
            {problem && problem !== 'emailInvalid' && t[problem]}
          </div>
          <Field
            name="email"
            label={t.email}
            type="email"
            autoComplete="username"
            inputMode="email"
            dir="ltr"
            value={email}
            disabled={!ready}
            error={problem === 'emailInvalid' ? t.emailInvalid : undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button type="submit" className="button" disabled={busy || !account || !ready}>
            {busy ? t.sending : t.send}
          </button>
        </form>
      )}
      <p>
        <Link prefetch={false} href={`/${locale}/sign-in`}>{t.backToSignIn}</Link>
      </p>
    </section>
  );
}
