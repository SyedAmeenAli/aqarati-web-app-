'use client';

import { useRouter } from 'next/navigation';
import { useSession } from '../../state/session';

/** 403 ACCOUNT_SUSPENDED: the session has already signed out of Firebase on this device. */
export function SuspendedView() {
  const { store, locale, texts } = useSession();
  const router = useRouter();
  const t = texts.suspended;
  return (
    <section aria-labelledby="suspended-title">
      <h1 id="suspended-title">{t.title}</h1>
      <p>{t.body}</p>
      <button
        type="button"
        className="button"
        onClick={() => {
          store.acknowledgeSuspension();
          router.replace(`/${locale}/sign-in`);
        }}
      >
        {t.ok}
      </button>
    </section>
  );
}
