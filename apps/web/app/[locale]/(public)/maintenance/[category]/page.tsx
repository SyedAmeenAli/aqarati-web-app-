import { DirectoryBanner } from '../../../../../src/components/public/DirectoryBanner';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState } from '../../../../../src/components/public/EmptyState';
import { Pagination } from '../../../../../src/components/public/Pagination';
import { categoryName, categoryNames, findCategory } from '../../../../../src/features/maintenance/categories';
import { normalizeWilayat, parseProviderQuery, providersHref, type ProviderQuery } from '../../../../../src/features/maintenance/providers';
import { readCategories, readProviders } from '../../../../../src/features/maintenance/read';
import { listMetadata } from '../../../../../src/features/professionals/directory-metadata';
import { directoryEntry, type DirectorySource } from '../../../../../src/components/public/directory/directory-source';
import { DirectoryResults } from '../../../../../src/features/professionals/DirectoryResults';
import { readLocations, type LocationTree } from '../../../../../src/features/professionals/read';
import { isLocale, type Locale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';
import { mapsBrowserKey, mediaPublicOrigin, publicConfig } from '../../../../../src/lib/public-config';
import { PRIVATE_ROBOTS } from '../../../../../src/lib/seo';

// The providers of one maintenance category (architecture 126.1): only a key of GET /maintenance/categories is a page
// (anything else is 404, without asking for providers). The first page from the renderer (public scope), then "load
// more" and the map in the browser. The wilayat filter is a GET form, so it has its own URL; only the bare category page
// is indexed (listMetadata). The API lists only providers whose service area includes the wilayat.

type Props = { params: Promise<{ locale: string; category: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, category: key } = await params;
  if (!isLocale(locale)) return {};
  const category = findCategory((await readCategories(locale)) ?? [], key);
  if (!category) return { robots: PRIVATE_ROBOTS };
  const { maintenance: t, header } = messages(locale);
  const name = categoryName(category, locale);
  const { clean } = parseProviderQuery(await searchParams);
  return listMetadata({
    locale,
    path: `/maintenance/${category.key}`,
    href: (language) => providersHref(language, category.key, {}),
    clean,
    title: `${t.providersTitle.replace('{category}', name)} | ${t.metaTitle} | ${header.brand}`,
    description: t.providersMetaDescription.replace('{category}', name),
    siteName: header.brand,
  });
}

const placeName = (place: { name_en: string; name_ar: string }, locale: Locale) => (locale === 'ar' ? place.name_ar : place.name_en);

function WilayatFilter({ locale, category, query, tree }: { locale: Locale; category: string; query: ProviderQuery; tree: LocationTree }) {
  const { professionals: p, maintenance: t } = messages(locale);
  return (
    <form className="filters filters--bar" method="get" action={providersHref(locale, category, {})} aria-labelledby="filters-title">
      <h2 id="filters-title" className="visually-hidden">
        {p.filtersTitle}
      </h2>
      <div className="field">
        <label htmlFor="filter-wilayat">{p.wilayat}</label>
        <select id="filter-wilayat" name="wilayat_id" defaultValue={query.wilayatId ?? ''}>
          <option value="">{t.allWilayats}</option>
          {tree.governorates.map((governorate) => (
            <optgroup key={governorate.id} label={placeName(governorate, locale)}>
              {governorate.wilayats.map((wilayat) => (
                <option key={wilayat.id} value={wilayat.id}>
                  {placeName(wilayat, locale)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="filters__actions">
        <button type="submit" className="button">
          {p.apply}
        </button>
        {query.wilayatId ? <a href={providersHref(locale, category, {})}>{p.clear}</a> : null}
      </div>
    </form>
  );
}

export default async function ProvidersPage({ params, searchParams }: Props) {
  const { locale, category: key } = await params;
  if (!isLocale(locale)) notFound();
  const list = await readCategories(locale);
  const category = findCategory(list ?? [], key);
  if (!list || !category) notFound();
  const { maintenance: t, professionals: p, cards } = messages(locale);
  const parsed = parseProviderQuery(await searchParams).query;
  // The filter tree and the first page are read together, as on the firm directory: the page is read again only when
  // the tree drops a wilayat that is not Oman's (a hand-made URL); a failed first read is then not thrown.
  const early = readProviders(locale, category.key, parsed).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  const tree = await readLocations(locale);
  const query = { ...normalizeWilayat(parsed, tree) };
  const first = await early;
  let read;
  if (query.wilayatId === parsed.wilayatId) {
    if (!first.ok) throw first.error;
    read = first.value;
  } else {
    read = await readProviders(locale, category.key, query);
  }
  // A cursor the API refused (stale or edited by hand) gave the first page: the page then carries no cursor.
  if (read && !read.cursor) delete query.cursor;
  const page = read?.page ?? null;
  const config = publicConfig();
  const name = categoryName(category, locale);
  const media = mediaPublicOrigin();
  const source: DirectorySource = { kind: 'providers', category: category.key, query, categoryNames: categoryNames(list, locale) };
  const resetKey = providersHref(locale, category.key, query) + (query.cursor ? `#cursor=${query.cursor}` : '');
  const texts = {
    viewLabel: p.viewLabel,
    viewGrid: p.viewGrid,
    viewList: p.viewList,
    viewMap: p.viewMap,
    loadMore: p.loadMore,
    loading: p.loading,
    loadError: p.loadError,
    retry: p.retry,
    mapLabel: t.mapLabel,
    mapError: p.mapError,
    mapListTitle: t.mapListTitle,
    mapListEmpty: t.mapListEmpty,
    mapUpdateError: p.mapUpdateError,
    mapMore: t.mapMore,
  };
  return (
    <main id="main" className="page directory">
      <DirectoryBanner title={t.providersTitle.replace('{category}', name)} lead={t.providersLead} photo="maint-home" />
      {tree ? <WilayatFilter locale={locale} category={category.key} query={query} tree={tree} /> : null}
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
            mapsKey={mapsBrowserKey()}
            mediaOrigin={media}
            texts={texts}
            cardTexts={cards}
            resetKey={resetKey}
          />
          {config.apiBaseUrl ? null : <Pagination path={providersHref(locale, category.key, {})} query={{ wilayat_id: query.wilayatId }} nextCursor={page.next_cursor} texts={cards} />}
        </section>
      ) : query.wilayatId ? (
        <EmptyState title={t.emptyTitle} body={t.emptyBody} action={<a href={providersHref(locale, category.key, {})}>{t.allWilayats}</a>} />
      ) : (
        <EmptyState title={t.emptyTitle} body={t.emptyAll} action={<a href={`/${locale}/maintenance`}>{t.allServices}</a>} />
      )}
    </main>
  );
}
