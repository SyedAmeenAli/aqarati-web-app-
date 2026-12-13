import { headers } from 'next/headers';
import { DEFAULT_LOCALE, isLocale, LOCALE_HEADER } from '../../../src/lib/locale';
import { messages } from '../../../src/lib/messages';

// 404 of a public page that called notFound() (a listing that is not public, a malformed id), inside the public
// shell. Unmatched URLs get app/global-not-found.tsx. Next.js passes no params here; proxy.ts sets LOCALE_HEADER.
export default async function PublicNotFound() {
  const value = (await headers()).get(LOCALE_HEADER);
  const locale = isLocale(value) ? value : DEFAULT_LOCALE;
  const { title, body, home } = messages(locale).notFound;
  return (
    <main id="main" className="page not-found">
      <h1>{title}</h1>
      <p>{body}</p>
      <p>
        <a className="button" href={`/${locale}`}>{home}</a>
      </p>
    </main>
  );
}
