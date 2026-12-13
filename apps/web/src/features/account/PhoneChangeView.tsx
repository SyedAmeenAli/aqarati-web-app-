'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useSession } from '../../state/session';
import { OtpForm } from '../onboarding/OtpForm';
import { normaliseOmanPhone } from '../onboarding/rules';

/**
 * A new phone number, as the app: the number (an Omani mobile, the sign-up check), then the code sent to it with the
 * sign-up's OTP form. Back on the account page once the number is confirmed.
 */
export function PhoneChangeView() {
  const { state, locale, texts } = useSession();
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  if (state.status !== 'signedIn') return null;
  const t = texts.phoneChange;
  const form = texts.onboarding.form;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalised = normaliseOmanPhone(value);
    if (!normalised) return setError(texts.onboarding.errors.phoneInvalid);
    if (state.status === 'signedIn' && normalised === state.me.user.phone) return setError(t.same);
    setError(null);
    setPhone(normalised);
  }

  return (
    <section aria-labelledby="phone-title">
      <h1 id="phone-title">{t.title}</h1>
      {phone ? (
        <OtpForm change={{ phone, onDone: () => router.push(`/${locale}/account?notice=phone-changed`) }} />
      ) : (
        <form className="form" method="post" noValidate onSubmit={submit}>
          <p>{t.body}</p>
          <div className="field">
            <label htmlFor="new-phone">{form.phone}</label>
            <input
              id="new-phone"
              name="tel"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              dir="ltr"
              value={value}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'new-phone-hint new-phone-error' : 'new-phone-hint'}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
            />
            <p id="new-phone-hint" className="hint">
              {form.phoneHint}
            </p>
            {error && (
              <p id="new-phone-error" className="field__error">
                {error}
              </p>
            )}
          </div>
          <div className="actions">
            <button type="submit" className="button">
              {t.send}
            </button>
            <a className="button button--secondary" href={`/${locale}/account`}>
              {t.back}
            </a>
          </div>
        </form>
      )}
    </section>
  );
}
