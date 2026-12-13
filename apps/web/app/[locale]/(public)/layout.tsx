import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { PublicShell } from '../../../src/components/shell/PublicShell';
import { isLocale } from '../../../src/lib/locale';

// Server-rendered public pages: public data only (the renderer), the same HTML for every visitor, kept by the CDN
// for one TTL (Cache-Control from proxy.ts). Never a cookie, never a user token.
export default async function PublicLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <PublicShell locale={locale}>{children}</PublicShell>;
}
