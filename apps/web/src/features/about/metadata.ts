import type { Metadata } from 'next';
import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';
import { publicMetadata } from '../../lib/seo';
import type { AboutPage } from './about-redirects';
import { pageTexts } from './pages';

type Env = Record<string, string | undefined>;

/**
 * Title, description, canonical URL, hreflang and Open Graph of an About page (src/lib/seo.ts). Titles end with
 * " — AQARATI" as on the old site; the About home keeps its full title. noindex outside production, like every
 * public page.
 */
export function aboutMetadata(locale: Locale, page: AboutPage, env: Env = process.env): Metadata {
  const { aboutUs, header } = messages(locale);
  const { title, description } = pageTexts(locale, page);
  return publicMetadata({
    locale,
    path: `/about-us${page}`,
    title: page === '' ? title : `${title}${aboutUs.titleSuffix}`,
    description,
    siteName: header.brand,
    env,
  });
}
