import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '../../tokens/tokens.css';
import '../globals.css';
import '../premium.css';
import { PrefsApplier } from '../../src/features/account/PrefsApplier';
import { Motion } from '../../src/components/Motion';
import { TelemetryReporter } from '../../src/components/TelemetryReporter';
import { direction, isLocale } from '../../src/lib/locale';
import { messages } from '../../src/lib/messages';

// Rendered per request: every response carries a new CSP nonce (proxy.ts). The proxy sends every path without
// /en or /ar to one of them, and the layout still refuses any other locale. Public pages are kept by the CDN for one
// TTL (Cache-Control from proxy.ts), so a cached page repeats its nonce until then (README). Each route group draws
// its own header: the public shell, or the brand header of the session pages.
export const dynamic = 'force-dynamic';

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { title, description } = messages(locale).meta;
  return { title, description, icons: { icon: '/brand/app-icon.png' } };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { header } = messages(locale);
  // The nonce of this response's CSP (proxy.ts), for the Trusted Types policy that must run before any other script.
  const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec((await headers()).get('content-security-policy') ?? '')?.[1];
  return (
    <html lang={locale} dir={direction(locale)}>
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- must run before the Next.js runtime loads chunks */}
        <script src="/trusted-types.js" nonce={nonce} />
        {/* Empty on purpose: Google Maps copies the nonce of the first <style nonce> onto the styles it injects. */}
        <style nonce={nonce} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          {header.skipToContent}
        </a>
        {children}
        <PrefsApplier />
        <Motion />
        <TelemetryReporter />
      </body>
    </html>
  );
}
