import { DirectoryBanner } from '../../../../src/components/public/DirectoryBanner';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState } from '../../../../src/components/public/EmptyState';
import { Pagination } from '../../../../src/components/public/Pagination';
import { readBrokers } from '../../../../src/features/aqarati_broker/read';
import { isCursor } from '../../../../src/features/professionals/directory';
import { listMetadata } from '../../../../src/features/professionals/directory-metadata';
import { directoryEntry, type DirectorySource } from '../../../../src/components/public/directory/directory-source';
import { DirectoryResults } from '../../../../src/features/professionals/DirectoryResults';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { mediaPublicOrigin, publicConfig } from '../../../../src/lib/public-config';

// The Aqarati Broker directory (architecture 126.1): the first page from the renderer (public scope), then "load
// more" in the browser. Cards carry the Aqarati Broker badge, a broker's listing count and the date they joined; no
// contact. Only the first page is indexed (listMetadata).

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const cursorOf = (search: Record<string, string | string[] | undefined>) => {
  const value = search['cursor'];
  return typeof value === 'string' && isCursor(value) ? value : undefined;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { brokers: t, header } = messages(locale);
  const search = await searchParams;
  return listMetadata({
    locale,
    path: '/brokers',
    href: (language) => `/${language}/brokers`,
    // A later page (any cursor value) is not the first page; other parameters (campaign links) change nothing.
    clean: search['cursor'] === undefined || search['cursor'] === '',
    title: `${t.metaTitle} | ${header.brand}`,
    description: t.metaDescription,
    siteName: header.brand,
  });
}

export default async function BrokersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { brokers: t, professionals: p, cards } = messages(locale);
  // Null when the renderer is not configured: the page shows no broker. A failure shows the error page; a cursor the
  // API refused (stale or edited by hand) gives the first page.
  const read = await readBrokers(locale, cursorOf(await searchParams));
  const page = read?.page ?? null;
  const config = publicConfig();
  const media = mediaPublicOrigin();
  const source: DirectorySource = { kind: 'brokers', lines: { cardLine: t.cardLine } };
  const texts = {
    viewLabel: p.viewLabel,
    viewGrid: p.viewGrid,
    viewList: p.viewList,
    viewMap: p.viewMap,
    loadMore: p.loadMore,
    loading: p.loading,
    loadError: p.loadError,
    retry: p.retry,
    mapLabel: p.mapLabel,
    mapError: p.mapError,
    mapListTitle: p.mapListTitle,
    mapListEmpty: p.mapListEmpty,
    mapUpdateError: p.mapUpdateError,
    mapMore: p.mapMore,
  };
  return (
    <main id="main" className="page directory">
      <DirectoryBanner title={t.title} lead={t.lead} photo="facade" />
      {page && page.items.length > 0 ? (
        <section aria-labelledby="results-title">
          <h2 id="results-title" className="visually-hidden">
            {p.resultsTitle}
          </h2>
          <DirectoryResults
            locale={locale}
            source={source}
            first={page.items.map((card) => directoryEntry(source, card, locale, media))}
            nextCursor={page.next_cursor}
            config={{ apiBaseUrl: config.apiBaseUrl, buildId: config.buildId }}
            mapsKey={null}
            mediaOrigin={media}
            texts={texts}
            cardTexts={cards}
            resetKey={`brokers#${read?.cursor ?? ''}`}
          />
          {config.apiBaseUrl ? null : <Pagination path={`/${locale}/brokers`} query={{}} nextCursor={page.next_cursor} texts={cards} />}
        </section>
      ) : (
        <EmptyState title={t.emptyTitle} body={t.emptyBody} />
      )}
    </main>
  );
}
