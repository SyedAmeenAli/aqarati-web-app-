import { DirectoryBanner } from '../../../../src/components/public/DirectoryBanner';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState } from '../../../../src/components/public/EmptyState';
import { Pagination } from '../../../../src/components/public/Pagination';
import { directoryEntry, type DirectorySource } from '../../../../src/components/public/directory/directory-source';
import { FilterSelect } from '../../../../src/features/properties/FilterSelect';
import { DirectoryResults } from '../../../../src/features/professionals/DirectoryResults';
import { directoryHref, normalizeLocations, normalizeService, parseDirectoryQuery, tabHref, typeChosen, type DirectoryQuery } from '../../../../src/features/professionals/directory';
import { directoryMetadata } from '../../../../src/features/professionals/directory-metadata';
import { readDirectory, readLocations, readProfessionalServices, type LocationTree, type ProfessionalService } from '../../../../src/features/professionals/read';
import { PROFESSIONAL_TYPES, SERVICE_TYPES } from '../../../../src/features/professionals/routes';
import { isLocale, type Locale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { mapsBrowserKey, mediaPublicOrigin, publicConfig } from '../../../../src/lib/public-config';

// The Development & Building directory (architecture 126.1): the first page of a type tab from the renderer
// (public scope), then "load more" in the browser. Filters are plain query parameters of a GET form, so every
// combination has its own URL; only a clean type tab page is indexed (directory-metadata.ts).

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { professionals: t, header } = messages(locale);
  const parsed = parseDirectoryQuery(await searchParams);
  return directoryMetadata({ locale, parsed, title: `${t.types[parsed.query.type]} | ${t.metaTitle} | ${header.brand}`, description: t.metaDescription, siteName: header.brand });
}

const placeName = (place: { name_en: string; name_ar: string }, locale: Locale) => (locale === 'ar' ? place.name_ar : place.name_en);

function Filters({ locale, query, tree, services }: { locale: Locale; query: DirectoryQuery; tree: LocationTree | null; services: ProfessionalService[] }) {
  const t = messages(locale).professionals;
  const governorate = tree?.governorates.find((item) => item.id === query.governorateId);
  const wilayats = governorate ? governorate.wilayats : (tree?.governorates.flatMap((item) => item.wilayats) ?? []);
  const areas = wilayats.find((item) => item.id === query.wilayatId)?.areas ?? [];
  const filtered = Boolean(query.serviceType || query.serviceId || query.governorateId || query.wilayatId || query.areaId);
  const select = (id: string, name: string, label: string, value: string | undefined, options: { id: string; label: string }[]) => (
    <FilterSelect key={name} id={id} name={name} label={label} anyLabel={t.any} options={options} defaultValue={value ?? ''} />
  );
  return (
    <form className="filters filters--bar" method="get" action={`/${locale}/professionals`} aria-labelledby="filters-title">
      <h2 id="filters-title" className="visually-hidden">
        {t.filtersTitle}
      </h2>
      <input type="hidden" name="type" value={query.type} />
      {query.type === 'interior_exterior' ? select('filter-service', 'service_type', t.serviceType, query.serviceType, SERVICE_TYPES.map((id) => ({ id, label: t.serviceTypes[id] }))) : null}
      {services.length > 0 ? select('filter-service-id', 'service_id', t.speciality, query.serviceId, services.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
      {tree ? select('filter-governorate', 'governorate_id', t.governorate, query.governorateId, tree.governorates.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
      {tree ? select('filter-wilayat', 'wilayat_id', t.wilayat, query.wilayatId, wilayats.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
      {tree && query.wilayatId && areas.length > 0 ? select('filter-area', 'area_id', t.area, query.areaId, areas.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
      <div className="filters__actions">
        <button type="submit" className="button">
          {t.apply}
        </button>
        {filtered ? <a href={directoryHref(locale, { type: query.type })}>{t.clear}</a> : null}
      </div>
    </form>
  );
}

export default async function ProfessionalsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { professionals: t, cards } = messages(locale);
  const search = await searchParams;
  const parsed = parseDirectoryQuery(search).query;
  // The filter tree and the first page are read together. The page is read for the query as written; only when the
  // tree drops a place id that does not belong (a rare, hand-made URL) is it read again for the corrected query, and a
  // failed first read is then not thrown. When the query stays as written, that failure is thrown as before.
  const early = readDirectory(locale, parsed).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  // The service filter is offered once a type is picked (the API lists services per type).
  const [tree, services] = await Promise.all([readLocations(locale), typeChosen(search) ? readProfessionalServices(locale, parsed.type) : Promise.resolve(null)]);
  const query = { ...normalizeService(normalizeLocations(parsed, tree), services) };
  const first = await early;
  // Null when the renderer is not configured: the page shows no firms. A failure shows the error page; a cursor the
  // API refused (stale or edited by hand) gives the first page, and the page then carries no cursor.
  let read;
  if (directoryHref(locale, query) === directoryHref(locale, parsed)) {
    if (!first.ok) throw first.error;
    read = first.value;
  } else {
    read = await readDirectory(locale, query);
  }
  if (read && !read.cursor) delete query.cursor;
  const page = read?.page ?? null;
  const config = publicConfig();
  const media = mediaPublicOrigin();
  const source: DirectorySource = { kind: 'professionals', query, lines: { typeLines: t.typeLines, serviceTypes: t.serviceTypes } };
  const resetKey = directoryHref(locale, query) + (query.cursor ? `&cursor=${query.cursor}` : '');
  return (
    <main id="main" className="page directory">
      <DirectoryBanner title={t.title} lead={t.lead} photo={({ development: 'apartments', construction: 'construction', architecture: 'facade', interior: 'interior' } as Record<string, string>)[parsed.type ?? ''] ?? 'apartments'} />
      <nav className="directory-tabs" aria-label={t.typesLabel}>
        <ul>
          {PROFESSIONAL_TYPES.map((type) => (
            <li key={type}>
              <a href={tabHref(locale, type, query)} aria-current={type === query.type ? 'page' : undefined}>
                {t.types[type]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <Filters locale={locale} query={query} tree={tree} services={services ?? []} />
      {page && page.items.length > 0 ? (
        <section aria-labelledby="results-title">
          <h2 id="results-title" className="visually-hidden">
            {t.resultsTitle}
          </h2>
          <DirectoryResults
            locale={locale}
            source={source}
            first={page.items.map((card) => directoryEntry(source, card, locale, media))}
            nextCursor={page.next_cursor}
            config={{ apiBaseUrl: config.apiBaseUrl, buildId: config.buildId }}
            mapsKey={mapsBrowserKey()}
            mediaOrigin={media}
            texts={t}
            cardTexts={cards}
            resetKey={resetKey}
          />
          {config.apiBaseUrl ? null : (
            <Pagination path={`/${locale}/professionals`} query={{ type: query.type, service_type: query.serviceType, service_id: query.serviceId, governorate_id: query.governorateId, wilayat_id: query.wilayatId, area_id: query.areaId }} nextCursor={page.next_cursor} texts={cards} />
          )}
        </section>
      ) : (
        <EmptyState title={t.emptyTitle} body={t.emptyBody} action={<a href={directoryHref(locale, { type: query.type })}>{t.clear}</a>} />
      )}
    </main>
  );
}
