'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call, newIdempotencyKey } from '../../api/client';
import { Icon } from '../../components/shell/Icon';
import { useSession } from '../../state/session';
import { codeDigits, duration, MAX_WRONG_CODES, otpProblem, type OtpProblem } from './otp';
import { toArabicDigits } from './digits';

/** A new number of an active account (the account page, W5): the code goes to it; onDone after it is confirmed. */
export interface PhoneChange {
  /** E.164, already checked as an Omani mobile. */
  phone: string;
  onDone: () => void;
}

/**
 * Phone verification after sign-up: the code goes by WhatsApp (the API falls back to SMS by itself), the wait
 * before another code comes from the API, both digit sets are accepted. Then the verification status for a
 * business account, the home page otherwise. With change: the same steps for a new number of an active account.
 */
export function OtpForm({ change }: { change?: PhoneChange } = {}) {
  const { state, store, locale, texts } = useSession();
  const router = useRouter();
  const t = texts.onboarding.otp;
  const api = store.api;
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ channel: 'sms' | 'whatsapp'; expires: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ key: OtpProblem | 'tooManyWrong'; wait?: number } | null>(null);
  const [wrong, setWrong] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const [transfer, setTransfer] = useState(false);
  const started = useRef(false);
  const verifyKey = useRef<{ code: string; key: string } | null>(null);
  const pending = state.status === 'signedIn' && state.me.user.account_state === (change ? 'active' : 'otp_pending');

  useEffect(() => {
    // The account page's own guard (SessionGate) handles a phone change.
    if (change) return;
    if (state.status === 'signedOut' || state.status === 'unavailable') {
      router.replace(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/verify-phone`)}`);
    } else if (state.status === 'suspended') {
      router.replace(`/${locale}/account-suspended`);
    } else if (state.status === 'signedIn' && state.me.user.account_state !== 'otp_pending') {
      router.replace(`/${locale}/${state.me.role_grants.length > 0 ? 'verification' : 'home'}`);
    }
  }, [state, locale, router, change]);

  // The resend countdown, from the API's wait (never shortened here).
  useEffect(() => {
    if (resendAt <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [resendAt, now]);

  async function send() {
    if (!api) return;
    setSending(true);
    setProblem(null);
    try {
      const answer = await call(api.POST('/auth/verify-phone/start', { params: { header: { 'Idempotency-Key': newIdempotencyKey() } }, body: change ? { channel: 'whatsapp', phone: change.phone } : { channel: 'whatsapp' } }));
      const at = Date.now();
      setSent({ channel: answer.channel, expires: answer.expires_in_seconds });
      setResendAt(at + answer.resend_after_seconds * 1000);
      setNow(at);
      setWrong(0);
      setCode('');
    } catch (error) {
      const { problem: key, retryAfterSeconds } = otpProblem(error);
      const at = Date.now();
      if (retryAfterSeconds !== undefined) setResendAt(at + retryAfterSeconds * 1000);
      setNow(at);
      setProblem({ key, wait: retryAfterSeconds });
    }
    setSending(false);
  }

  useEffect(() => {
    if (!pending || started.current) return;
    started.current = true;
    void send();
    // send() reads only refs and setters: it runs once, when the account is known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  async function verify(confirmTransfer: boolean) {
    if (!api || code.length !== 6) return;
    setBusy(true);
    setProblem(null);
    // One key per code entered; the same key again only when the same code is retried after no answer.
    if (verifyKey.current?.code !== code) verifyKey.current = { code, key: newIdempotencyKey() };
    try {
      await call(api.POST('/auth/verify-phone', { params: { header: { 'Idempotency-Key': verifyKey.current.key } }, body: { code, confirm_transfer: confirmTransfer } }));
      setTransfer(false);
      // The session reads GET /me (active, or the new number) and the page moves on.
      await store.refresh();
      change?.onDone();
      return;
    } catch (error) {
      const { problem: key, retryAfterSeconds } = otpProblem(error);
      if (key !== 'network') verifyKey.current = null;
      if (key === 'transferRequired') setTransfer(true);
      else if (key === 'invalidCode') {
        const count = wrong + 1;
        setWrong(count);
        setProblem({ key: count >= MAX_WRONG_CODES ? 'tooManyWrong' : 'invalidCode' });
      } else {
        if (retryAfterSeconds !== undefined) setResendAt(Date.now() + retryAfterSeconds * 1000);
        setProblem({ key, wait: retryAfterSeconds });
      }
    }
    setBusy(false);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void verify(false);
  }

  const left = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const blocked = !sent || wrong >= MAX_WRONG_CODES || problem?.key === 'limitReached';
  const phone = change ? change.phone : pending ? state.me.user.phone : null;
  const wait = problem?.wait ?? 0;
  // A limit without a wait from the API: the general 'try again later'.
  const message = problem && (problem.key === 'limitReached' ? (wait > 0 ? t.limitReached.replace('{time}', duration(wait, locale, t)) : t.rateLimited) : t[problem.key === 'invalidCode' ? 'invalid' : problem.key === 'transferRequired' ? 'generic' : problem.key]);

  if (state.status === 'error') {
    // GET /me could not be read: the account is there, only the page is not.
    return (
      <section aria-labelledby="otp-title">
        <h1 id="otp-title">{texts.session.retryTitle}</h1>
        <p>{texts.session.retryBody}</p>
        <button type="button" className="button" onClick={() => void store.refresh()}>
          {texts.session.retry}
        </button>
      </section>
    );
  }
  if (!pending) {
    return (
      <p role="status" aria-busy="true">
        {texts.session.loading}
      </p>
    );
  }
  const Title = change ? 'h2' : 'h1';
  return (
    <section className={change ? undefined : 'signup-step signup-step--otp'} aria-labelledby="otp-title">
      {!change && (
        <span className="otp-badge">
          <Icon name="phone" />
        </span>
      )}
      <Title id="otp-title">{t.title}</Title>
      <p>
        {sending
          ? t.sending
          : sent &&
            (sent.channel === 'whatsapp' ? t.sentWhatsApp : t.sentSms).split('{phone}').flatMap((part, index) =>
              index === 0 ? [part] : [<bdi key={index} dir="ltr">{locale === 'ar' ? toArabicDigits(phone ?? '') : phone}</bdi>, part],
            )}
      </p>
      {sent?.channel === 'sms' && <p className="hint">{t.smsFallback}</p>}
      {sent && <p className="hint">{t.expiresIn.replace('{time}', duration(sent.expires, locale, t))}</p>}
      <div id="otp-problem" role="alert" className={message ? 'notice notice--error' : undefined}>
        {message}
      </div>
      {transfer ? (
        <div className="notice">
          <h2>{t.transferTitle}</h2>
          <p>{t.transferBody}</p>
          <div className="actions">
            <button type="button" className="button" disabled={busy} onClick={() => void verify(true)}>
              {t.transferConfirm}
            </button>
            <button type="button" className="button button--secondary" onClick={() => setTransfer(false)}>
              {t.transferCancel}
            </button>
          </div>
        </div>
      ) : (
        <form className="form" method="post" noValidate onSubmit={onSubmit} aria-busy={busy}>
          <div className="field">
            <label htmlFor="otp-code">{t.codeLabel}</label>
            <input
              id="otp-code"
              className="code-input"
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              dir="ltr"
              value={locale === 'ar' ? toArabicDigits(code) : code}
              disabled={blocked || busy}
              aria-invalid={problem?.key === 'invalidCode' || problem?.key === 'tooManyWrong' ? true : undefined}
              aria-describedby={message ? 'otp-problem' : undefined}
              onChange={(event) => setCode(codeDigits(event.target.value))}
            />
          </div>
          <button type="submit" className="button" disabled={blocked || busy || code.length !== 6}>
            {busy ? t.verifying : t.verify}
          </button>
        </form>
      )}
      <button type="button" className="button button--secondary" disabled={sending || left > 0} onClick={() => void send()}>
        {left > 0 ? t.resendIn.replace('{time}', duration(left, locale, t)) : t.resend}
      </button>
    </section>
  );
}
