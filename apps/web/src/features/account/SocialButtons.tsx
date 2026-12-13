'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { call } from '../../api/client';
import { socialMode, type SocialProvider } from '../../platform/auth';
import { useSession } from '../../state/session';
import type { SocialOutcome } from '../../state/session-store';
import { PURPOSE_SLUG } from '../onboarding/rules';
import { SOCIAL_PURPOSE } from '../onboarding/social';

const noSubscription = () => () => {};
const BRAND: Record<SocialProvider, string> = { google: 'Google', apple: 'Apple' };

/** The providers' own marks (decorative: the button text names the provider). */
function ProviderMark({ provider }: { provider: SocialProvider }) {
  if (provider === 'apple') {
    return (
      <svg className="social__mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M16.37 12.63c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.19-1.73-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.1 8.79.73 1.06 1.6 2.25 2.74 2.21 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.7.71 2.87.69 1.19-.02 1.94-1.08 2.66-2.15.84-1.23 1.19-2.43 1.21-2.49-.03-.01-2.32-.89-2.34-3.53ZM14.18 6.15c.6-.74 1.01-1.75.9-2.77-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.69-.92 2.69.97.08 1.96-.49 2.56-1.23Z" />
      </svg>
    );
  }
  return (
    <svg className="social__mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M23.5 12.27c0-.82-.07-1.6-.21-2.36H12v4.46h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.72Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4.01-3.1Z" />
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.87 8.88 4.76 12 4.76Z" />
    </svg>
  );
}

/**
 * "Continue with Google" and "Continue with Apple" (T365, as the app's T342), on the sign-in page and the end-user
 * sign-up path only. A popup on desktop, a full-page redirect on phones and iOS Safari: back on this page, the result
 * is read once. Then home (or next), the phone code, the short end-user sign-up, or the password once to link.
 * A closed popup says nothing; no token, email or name is logged. Apple is offered only while apple_sign_in of
 * GET /app/config is on (off until the environment's Apple provider is ready; the API switches it, no new build).
 */
export function SocialButtons({ next, onLink }: { next: string | null; onLink?: () => void }) {
  const { store, locale, texts } = useSession();
  const router = useRouter();
  const t = texts.signIn.social;
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const handled = useRef(false);
  const signingUp = useSyncExternalStore(store.subscribe, () => store.socialSignup() !== null, () => false);
  // Read once per page into this component, not the session query cache: a sign-out clears that cache and would
  // drop the answer on a signed-out page. A failed read keeps Google alone.
  const [apple, setApple] = useState(false);
  useEffect(() => {
    const publicApi = store.publicApi ?? store.api;
    if (!publicApi) return;
    let live = true;
    call(publicApi.GET('/app/config', { params: { query: { platform: 'web' } } })).then(
      (appConfig) => live && setApple(appConfig.flags.apple_sign_in === true),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [store]);
  const providers: readonly SocialProvider[] = apple ? ['google', 'apple'] : ['google'];

  const follow = (outcome: SocialOutcome, provider: SocialProvider | null) => {
    switch (outcome) {
      case 'home':
      case 'locked':
        // A locked account sees its notice on the account page (guards).
        return router.replace(next ?? `/${locale}/account`);
      case 'otp':
        return router.replace(`/${locale}/verify-phone`);
      case 'signup':
        return router.push(`/${locale}/signup/${PURPOSE_SLUG[SOCIAL_PURPOSE]}`);
      case 'link':
        return onLink ? onLink() : router.push(`/${locale}/sign-in${next ? `?next=${encodeURIComponent(next)}` : ''}`);
      case 'network':
        return setMessage(texts.signIn.errors.network);
      case 'unavailable':
        return setMessage(provider ? t.unavailable.replace('{provider}', BRAND[provider]) : texts.signIn.errors.unavailable);
      case 'failed':
        return setMessage(texts.signIn.errors.generic);
      default:
        // Cancelled, already on its way, or leaving for the provider: nothing to say.
        return undefined;
    }
  };

  // Back from a redirect sign-in: read its result once.
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    void store.resumeSocial().then((outcome) => {
      if (outcome) follow(outcome, null);
    });
    // follow reads the latest props; the result is read once per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  async function start(provider: SocialProvider) {
    setMessage(null);
    setBusy(provider);
    const outcome = await store.socialSignIn(provider, socialMode(navigator.userAgent, navigator.maxTouchPoints));
    if (outcome !== 'redirecting') setBusy(null);
    follow(outcome, provider);
  }

  // The short sign-up after Google or Apple is open: the buttons are not offered again.
  if (signingUp) return null;
  return (
    <div className="social" aria-busy={busy !== null}>
      <p className="social__or">{t.or}</p>
      {message ? (
        <div role="alert" className="notice notice--error">
          {message}
        </div>
      ) : null}
      <div className="social__buttons">
        {providers.map((provider) => (
          <button key={provider} type="button" className="button button--secondary" disabled={!ready || busy !== null} onClick={() => void start(provider)}>
            <ProviderMark provider={provider} />
            {t[provider]}
          </button>
        ))}
      </div>
    </div>
  );
}
