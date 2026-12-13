import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SessionShell } from '../../../src/components/session/SessionShell';
import { isLocale } from '../../../src/lib/locale';

// Session-guarded customer pages: signed in, account confirmed (src/state/guards.ts).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SessionShell locale={locale} area="account">
      {children}
    </SessionShell>
  );
}
