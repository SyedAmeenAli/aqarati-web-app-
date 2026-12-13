'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSession } from '../../state/session';
import { deleteAccount, reauthProblem, type AccountProblem, type ReauthProblem } from './actions';

type Step = 'explain' | 'password' | 'confirm' | 'deleting';

/**
 * Deleting the account, as the app: what happens, the password (Firebase re-authentication: the API needs a recent
 * sign-in), the typed word, then DELETE /me. Nothing is sent before the last button. Once the deletion is scheduled
 * the session ends at once (drafts, cache and the Firebase user go) and the sign-in page shows the erase date.
 * A 403 RECENT_SIGN_IN_REQUIRED asks for the password once more and repeats the call once. The password lives in
 * the field only until Firebase answers.
 */
export function DeleteAccountView() {
  const { state, store, security, locale, texts } = useSession();
  const [step, setStep] = useState<Step>('explain');
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [checking, setChecking] = useState(false);
  const [reauthError, setReauthError] = useState<ReauthProblem | null>(null);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  /** After a 403 RECENT_SIGN_IN_REQUIRED: the deletion runs again once, right after the password. */
  const retry = useRef<'none' | 'pending' | 'used'>('none');
  /** Each step's heading takes the focus, so keyboard and screen reader users start the step at its top. */
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (step === 'password' || step === 'confirm') heading.current?.focus();
  }, [step]);
  if (state.status !== 'signedIn') return null;
  const t = texts.deleteAccount;

  async function runDelete() {
    if (!store.api) return;
    setStep('deleting');
    setProblem(null);
    const result = await deleteAccount(store.api);
    if (result.kind === 'scheduled') {
      setWord('');
      await store.signOut('deleted', result.erasedOn);
    } else if (result.kind === 'recentSignIn' && retry.current === 'none') {
      retry.current = 'pending';
      setStep('password');
    } else {
      setProblem(result.kind === 'failed' ? result.problem : 'generic');
      setStep('confirm');
    }
  }

  async function confirmPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking || !password) return;
    if (!security) return setPassword('');
    setChecking(true);
    setReauthError(null);
    let failed: ReauthProblem | null = null;
    try {
      await security.reauthenticate(password);
    } catch (error) {
      failed = reauthProblem(error);
    }
    setPassword('');
    setChecking(false);
    if (failed) return setReauthError(failed);
    if (retry.current === 'pending') {
      retry.current = 'used';
      return void runDelete();
    }
    setStep('confirm');
  }

  const matches = word.trim().toLowerCase() === t.word.toLowerCase();

  return (
    <section aria-labelledby="delete-title">
      <h1 id="delete-title">{t.title}</h1>
      {step === 'explain' && (
        <>
          <p className="hint">{t.subtitle}</p>
          <p className="notice notice--error">{t.explain}</p>
          <div className="actions">
            <a className="button" href={`/${locale}/account`}>
              {t.keep}
            </a>
            <button type="button" className="button button--secondary button--danger" onClick={() => setStep('password')}>
              {t.continue}
            </button>
          </div>
        </>
      )}

      {step === 'password' && (
        <form className="form" method="post" noValidate onSubmit={(event) => void confirmPassword(event)} aria-busy={checking} aria-labelledby="reauth-title">
          <h2 id="reauth-title" ref={heading} tabIndex={-1}>
            {t.reauthTitle}
          </h2>
          <p>{t.reauthBody}</p>
          <div className="field">
            <label htmlFor="reauth-password">{t.password}</label>
            <input
              id="reauth-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={checking}
              aria-invalid={reauthError === 'wrongPassword' ? true : undefined}
              aria-describedby={reauthError ? 'reauth-error' : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {reauthError && (
            <p id="reauth-error" className="notice notice--error" role="alert">
              {t.reauth[reauthError]}
            </p>
          )}
          <button type="submit" className="button" disabled={checking || password.length === 0}>
            {checking ? t.checking : t.confirm}
          </button>
        </form>
      )}

      {(step === 'confirm' || step === 'deleting') && (
        <form
          className="form"
          method="post"
          noValidate
          aria-busy={step === 'deleting'}
          aria-labelledby="delete-confirm-title"
          onSubmit={(event) => {
            event.preventDefault();
            if (matches && step === 'confirm') void runDelete();
          }}
        >
          <h2 id="delete-confirm-title" ref={heading} tabIndex={-1}>
            {t.typeTitle.replace('{word}', t.word)}
          </h2>
          <p>{t.confirmSubtitle}</p>
          <div className="field">
            <label htmlFor="delete-word">{t.confirmation}</label>
            <input id="delete-word" name="confirmation" autoComplete="off" value={word} disabled={step === 'deleting'} onChange={(event) => setWord(event.target.value)} />
          </div>
          {problem && (
            <p className="notice notice--error" role="alert">
              {texts.account.problems[problem]}
            </p>
          )}
          <button type="submit" className="button button--danger" disabled={!matches || step === 'deleting'}>
            {step === 'deleting' ? t.deleting : t.action}
          </button>
        </form>
      )}
    </section>
  );
}
