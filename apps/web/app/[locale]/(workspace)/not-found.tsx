import { headers } from 'next/headers';
import { DEFAULT_LOCALE, isLocale, LOCALE_HEADER } from '../../../src/lib/locale';
import { messages } from '../../../src/lib/messages';

// 404 of a workspace page that called notFound() (a malformed listing id), inside the workspace frame and in the
// page language. Next.js passes no params here; proxy.ts sets LOCALE_HEADER. The answer stays 200: the page renders
// inside the session gate, after the response has started (private, no-store, noindex).
export default async function WorkspaceNotFound() {
  const value = (await headers()).get(LOCALE_HEADER);
  const locale = isLocale(value) ? value : DEFAULT_LOCALE;
  const { title, body, home } = messages(locale).notFound;
  return (
    <section aria-labelledby="not-found-title">
      <h1 id="not-found-title">{title}</h1>
      <p>{body}</p>
      <p>
        <a href={`/${locale}/home`}>{home}</a>
      </p>
    </section>
  );
}
