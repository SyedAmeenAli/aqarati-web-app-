'use client';

import { usePathname } from 'next/navigation';
import '../tokens/tokens.css';
import './globals.css';
import { ERROR_TEXTS, requestIdOf } from '../src/lib/error-texts';
import { direction, isLocale, type Locale } from '../src/lib/locale';

/**
 * A page that could not be rendered (for example the API is down): answered with 500 and Cache-Control no-store by
 * Next.js, so the CDN never keeps it. Shows the request id of the failed API call, which support can look up.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const segment = (usePathname() ?? '').split('/')[1];
  const locale: Locale = isLocale(segment) ? segment : 'en';
  const t = ERROR_TEXTS[locale];
  const requestId = requestIdOf(error.digest);
  return (
    <html lang={locale} dir={direction(locale)}>
      <head>
        <title>{t.title}</title>
      </head>
      <body>
        <main id="main" className="page">
          <h1>{t.title}</h1>
          <p>{t.body}</p>
          {requestId ? (
            <p>
              {t.requestId}: <code>{requestId}</code>
            </p>
          ) : null}
          <p className="error-actions">
            <button type="button" className="button" onClick={() => window.location.reload()}>
              {t.retry}
            </button>
            <a className="button button--secondary" href={`/${locale}`}>
              {t.home}
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
