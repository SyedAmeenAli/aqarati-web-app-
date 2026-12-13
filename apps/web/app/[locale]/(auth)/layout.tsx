import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SessionShell } from '../../../src/components/session/SessionShell';
import { isLocale } from '../../../src/lib/locale';

// Sign-in, sign-up, phone code, password reset, invitations and the suspension page: no guard, so a signed-out
// visitor can open them.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SessionShell locale={locale}>
      {children}
    </SessionShell>
  );
}
