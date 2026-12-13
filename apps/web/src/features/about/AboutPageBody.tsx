import type { Locale } from '../../lib/locale';
import type { AboutPage } from './about-redirects';
import { AboutLinks } from './sections';
import { AboutView } from './views';

/** The <main> of an About page: the page, then the About links. */
export function AboutPageBody({ locale, page }: { locale: Locale; page: AboutPage }) {
  return (
    <main id="main" className="page about">
      <AboutView locale={locale} page={page} />
      <AboutLinks locale={locale} />
    </main>
  );
}
