'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '../../state/session';
import { navFor } from './nav';

/** /workspace: opens the account's first destination, as the app's agent workspace; else says the pages come later. */
export function WorkspaceHome() {
  const { state, locale, texts } = useSession();
  const router = useRouter();
  const first = state.status === 'signedIn' ? navFor(state.me)[0] : undefined;
  useEffect(() => {
    if (first) router.replace(`/${locale}${first.path}`);
  }, [first, locale, router]);
  if (state.status !== 'signedIn') return null;
  const t = texts.workspace;
  if (first) {
    return (
      <p role="status" aria-busy="true">
        {t.listings.loading}
      </p>
    );
  }
  return (
    <section aria-labelledby="workspace-title">
      <h1 id="workspace-title">{t.title}</h1>
      <p>{t.body}</p>
    </section>
  );
}
