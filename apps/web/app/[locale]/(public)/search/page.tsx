import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { searchRobots } from '../../../../src/features/search/search';
import { SearchView } from '../../../../src/features/search/SearchView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { publicConfig } from '../../../../src/lib/public-config';
import { publicMetadata } from '../../../../src/lib/seo';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { search, header } = messages(locale);
  // Search results are never indexed, in any environment; links are followed in production only.
  return {
    ...publicMetadata({ locale, path: '/search', title: search.title, description: search.description, siteName: header.brand }),
    robots: searchRobots(),
  };
}

/**
 * Global search, rendered in the browser: the HTML is the same for every query (no words in it), and the results
 * come from GET /search with the visitor's own identity, never through the renderer.
 */
export default async function SearchPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { search, cards } = messages(locale);
  return (
    <main id="main" className="page search-page">
      <h1>{search.title}</h1>
      <SearchView locale={locale} texts={search} cards={cards} config={publicConfig()} />
    </main>
  );
}
