import type { Metadata } from 'next';
import { headers } from 'next/headers';
import '../tokens/tokens.css';
import './globals.css';
import { BrandHeader } from '../src/components/BrandHeader';
import { DEFAULT_LOCALE, direction, isLocale, LOCALE_HEADER } from '../src/lib/locale';
import { messages } from '../src/lib/messages';

// 404 for every unmatched URL, rendered on the server as a whole page. The root layout sits under [locale], so
// Next.js cannot compose this page from it; the proxy passes the locale of the path in LOCALE_HEADER.
export const metadata: Metadata = { robots: { index: false } };

export default async function GlobalNotFound() {
  const value = (await headers()).get(LOCALE_HEADER);
  const locale = isLocale(value) ? value : DEFAULT_LOCALE;
  const { title, body, home } = messages(locale).notFound;
  return (
    <html lang={locale} dir={direction(locale)}>
      <body>
        <BrandHeader locale={locale} />
        <main id="main" className="page not-found">
          <h1>{title}</h1>
          <p>{body}</p>
          <p>
            <a className="button" href={`/${locale}`}>{home}</a>
          </p>
        </main>
      </body>
    </html>
  );
}
