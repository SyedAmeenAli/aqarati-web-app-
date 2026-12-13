'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '../../state/session';

/**
 * A call answered 403 VERIFICATION_REQUIRED or ROLE_NOT_APPROVED (src/api/client.ts): the page moves to the
 * verification status, where the role's documents and next step are. Renders nothing.
 */
export function VerificationRedirect() {
  const { store, locale, verificationRequired } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!verificationRequired) return;
    store.acknowledgeVerification();
    const target = `/${locale}/verification`;
    if (pathname !== target) router.push(target);
  }, [verificationRequired, store, locale, pathname, router]);

  return null;
}
