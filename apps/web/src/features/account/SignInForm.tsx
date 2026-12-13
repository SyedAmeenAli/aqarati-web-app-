'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { formatDay } from '../../lib/format';
import { useSession } from '../../state/session';
import type { SignInError } from '../../state/session-store';
import { SocialButtons } from './SocialButtons';

const noSubscription = () => () => {};
const BRAND = { google: 'Google', apple: 'Apple' } as const;

/**
 * Email and password sign-in, with links to sign-up and the password reset. Every wrong-email or wrong-password
 * answer gets the same message. The button works only once the page runs in the browser, so the form never posts
 * to the server.
 */
export function SignInForm({ next }: { next: string | null }) {
  const { state, store, locale, texts } = useSession();
  const router = useRouter();
  const t = texts.signIn;
  // False in the server HTML and while hydrating, true once the page runs in the browser.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Exclude<SignInError, 'suspended' | 'signedOut'> | 'required' | null>(null);
  // A Google or Apple sign-in whose email has a password account (T342): the password once, then the link.
  const [link, setLink] = useState(() => store.pendingLink());
  const [linking, setLinking] = useState(false);
  const [linkFailed, setLinkFailed] = useState(false);
  const home = next ?? `/${locale}/account`;

  useEffect(() => {
    if (state.status === 'signedIn' && !linking) router.replace(home);
    if (state.status === 'suspended') router.replace(`/${locale}/account-suspended`);
  }, [state.status, home, linking, locale, router]);

  // Leaving the page without signing in drops the kept credential.
  useEffect(() => () => store.dropLink(), [store]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    if (!email || !password) {
      setError('required');
      return;
    }
    setBusy(true);
    setError(null);
    if (link) setLinking(true);
    const result = await store.signIn(email, password, form.get('keep') === 'on');
    if (result.ok && link) {
      // Signed in either way; a link that failed says so before the page moves on.
      if (await store.linkSocial()) setLinking(false);
      else setLinkFailed(true);
    } else setLinking(false);
    setBusy(false);
    // Suspended: the page follows the session to the suspension page. Signed out by the API: its reason shows.
    if (!result.ok && result.error !== 'suspended' && result.error !== 'signedOut') setError(result.error);
  }

  if (linkFailed && link) {
    return (
      <section aria-labelledby="sign-in-title">
        <h1 id="sign-in-title">{t.title}</h1>
        <p className="notice" role="status">
          {t.social.linkFailed.replace('{provider}', BRAND[link.provider])}
        </p>
        <Link prefetch={false} className="button" href={home}>
          {t.social.continue}
        </Link>
      </section>
    );
  }

  const unavailable = state.status === 'unavailable';
  const reason = state.status === 'signedOut' ? state.reason : undefined;
  const problem = unavailable ? 'unavailable' : error;
  return (
    <section aria-labelledby="sign-in-title">
      <h1 id="sign-in-title">{t.title}</h1>
      <p>{t.subtitle}</p>
      {link && (
        <p className="notice" role="status">
          {t.social.linkExisting.replace('{provider}', BRAND[link.provider])}
        </p>
      )}
      {reason && !problem && !link && (
        <div className="notice" role="status">
          <p>{t.reasons[reason]}</p>
          {reason === 'deleted' && state.status === 'signedOut' && state.erasedOn && (
            <p>{texts.deleteAccount.doneBody.replace('{date}', formatDay(state.erasedOn, locale))}</p>
          )}
        </div>
      )}
      <div role="alert" className={problem ? 'notice notice--error' : undefined}>
        {problem && (problem === 'required' ? t.required : t.errors[problem])}
      </div>
      <form className="form" method="post" noValidate onSubmit={onSubmit} aria-busy={busy}>
        <label className="field">
          <span>{t.email}</span>
          <input name="email" type="email" autoComplete="username" inputMode="email" dir="ltr" required defaultValue={link?.email ?? undefined} />
        </label>
        <label className="field">
          <span>{t.password}</span>
          <input name="password" type="password" autoComplete="current-password" dir="ltr" required />
        </label>
        <label className="field field--check">
          <input name="keep" type="checkbox" aria-describedby="keep-hint" />
          <span>{t.keepSignedIn}</span>
        </label>
        <p id="keep-hint" className="hint">
          {t.keepSignedInHint}
        </p>
        <button type="submit" className="button" disabled={!ready || busy || unavailable}>
          {busy ? t.submitting : t.submit}
        </button>
      </form>
      <SocialButtons next={next} onLink={() => setLink(store.pendingLink())} />
      <p className="links">
        <Link prefetch={false} href={`/${locale}/forgot`}>{t.forgot}</Link>
        <Link prefetch={false} href={`/${locale}/signup`}>{t.createAccount}</Link>
      </p>
    </section>
  );
}
