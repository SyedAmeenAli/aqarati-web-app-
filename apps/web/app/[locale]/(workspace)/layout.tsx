import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SessionShell } from '../../../src/components/session/SessionShell';
import { WorkspaceFrame } from '../../../src/features/workspace/WorkspaceFrame';
import { isLocale } from '../../../src/lib/locale';

// Business workspace pages: signed in, confirmed, an approved business grant and the business workspace. The frame
// adds the workspace navigation (src/features/workspace/nav.ts).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SessionShell locale={locale} area="workspace">
      <WorkspaceFrame>{children}</WorkspaceFrame>
    </SessionShell>
  );
}
