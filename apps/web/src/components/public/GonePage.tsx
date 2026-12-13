import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';

/**
 * Body of an expired item's page (the detail route answers 410): what happened, a link to similar results and,
 * when homeHref is given, one to the landing page.
 */
export function GonePage({ locale, similarHref, homeHref }: { locale: Locale; similarHref: string; homeHref?: string }) {
  const { cards: t, notFound } = messages(locale);
  return (
    <main id="main" className="page">
      <h1>{t.goneTitle}</h1>
      <p>{t.goneBody}</p>
      <ul className="gone-links">
        <li>
          <a href={similarHref}>{t.goneLink}</a>
        </li>
        {homeHref ? (
          <li>
            <a href={homeHref}>{notFound.home}</a>
          </li>
        ) : null}
      </ul>
    </main>
  );
}
